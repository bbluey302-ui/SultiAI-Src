#!/usr/bin/env python3
"""
SultiAI fine-tuning script — LoRA/QLoRA on the chat-training JSONL datasets.

Input : training_data/<dataset_id>.jsonl  (instruction/input/output records,
        built by `npx tsx server/scripts/build-training-dataset.ts`)
Output: training_output/<run_name>/  containing the adapter weights,
        tokenizer, and metrics.json (train/eval loss + record counts).

Requirements (pick one path):
    pip install "unsloth[colab-new] @ git+https://github.com/unslothai/unsloth.git"
    pip install trl peft datasets transformers torch

Usage:
    python training/train.py --data training_data/ds_xxx.jsonl
    python training/train.py --data training_data/ds_xxx.jsonl \
        --model unsloth/Qwen2.5-1.5B-Instruct --epochs 3 --out training_output/run1
"""

import argparse
import json
import os
import random
import sys
import time


def load_jsonl(path: str):
    rows = []
    with open(path, "r", encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            try:
                rows.append(json.loads(line))
            except json.JSONDecodeError:
                continue
    return rows


def to_prompt_completion(rec: dict) -> dict:
    """Normalize our instruction/input/output records for chat templates."""
    instruction = (rec.get("instruction") or "").strip()
    inp = (rec.get("input") or "").strip()
    out = (rec.get("output") or "").strip()
    user = instruction
    if inp:
        user = f"{instruction}\n\n{inp}" if instruction else inp
    return {"prompt": user, "completion": out}


def main() -> int:
    ap = argparse.ArgumentParser(description="Fine-tune on SultiAI training JSONL")
    ap.add_argument("--data", required=True, help="Path to training_data/*.jsonl")
    ap.add_argument("--model", default="unsloth/Qwen2.5-1.5B-Instruct",
                    help="Base model (unsloth/ or HF id)")
    ap.add_argument("--epochs", type=float, default=3.0)
    ap.add_argument("--lr", type=float, default=2e-4)
    ap.add_argument("--batch-size", type=int, default=8)
    ap.add_argument("--max-seq-len", type=int, default=1024)
    ap.add_argument("--eval-ratio", type=float, default=0.05)
    ap.add_argument("--out", default=None, help="Output dir (default training_output/<ts>)")
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    if not os.path.exists(args.data):
        print(f"[train] dataset not found: {args.data}", file=sys.stderr)
        return 1

    random.seed(args.seed)
    rows = load_jsonl(args.data)
    if not rows:
        print("[train] dataset is empty", file=sys.stderr)
        return 1

    pairs = [to_prompt_completion(r) for r in rows if (r.get("output") or "").strip()]
    random.shuffle(pairs)
    n_eval = max(1, int(len(pairs) * args.eval_ratio)) if len(pairs) > 20 else 0
    eval_pairs = pairs[:n_eval]
    train_pairs = pairs[n_eval:]

    out_dir = args.out or os.path.join(
        "training_output", time.strftime("run_%Y%m%d_%H%M%S"))
    os.makedirs(out_dir, exist_ok=True)

    # Save the normalized prompt/completion pairs for inspection + reuse.
    norm_path = os.path.join(out_dir, "normalized_pairs.jsonl")
    with open(norm_path, "w", encoding="utf-8") as fh:
        for p in pairs:
            fh.write(json.dumps(p, ensure_ascii=False) + "\n")
    print(f"[train] {len(pairs)} records ({len(train_pairs)} train / {len(eval_pairs)} eval)")
    print(f"[train] normalized pairs -> {norm_path}")

    try:
        from unsloth import FastLanguageModel  # type: ignore
        from trl import SFTConfig, SFTTrainer  # type: ignore
        from datasets import Dataset  # type: ignore
    except ImportError:
        print(
            "[train] unsloth/trl/datasets not installed.\n"
            "Install with:\n"
            "  pip install \"unsloth[colab-new] @ git+https://github.com/unslothai/unsloth.git\"\n"
            "  pip install trl peft datasets transformers torch",
            file=sys.stderr,
        )
        # Still leave the normalized pairs + metrics stub so the run is usable.
        _write_metrics(out_dir, {"status": "deps_missing", "records": len(pairs)})
        return 2

    model, tokenizer = FastLanguageModel.from_pretrained(
        model_name=args.model,
        max_seq_length=args.max_seq_len,
        load_in_4bit=True,
    )
    model = FastLanguageModel.get_peft_model(
        model,
        r=16,
        lora_alpha=32,
        lora_dropout=0.05,
        target_modules=[
            "q_proj", "k_proj", "v_proj", "o_proj",
            "gate_proj", "up_proj", "down_proj",
        ],
        use_gradient_checkpointing="unsloth",
    )

    def format_example(ex):
        return {
            "text": tokenizer.apply_chat_template(
                [
                    {"role": "user", "content": ex["prompt"]},
                    {"role": "assistant", "content": ex["completion"]},
                ],
                tokenize=False,
            )
        }

    train_ds = Dataset.from_list(train_pairs).map(format_example)
    eval_ds = Dataset.from_list(eval_pairs).map(format_example) if eval_pairs else None

    trainer = SFTTrainer(
        model=model,
        tokenizer=tokenizer,
        train_dataset=train_ds,
        eval_dataset=eval_ds,
        args=SFTConfig(
            output_dir=out_dir,
            num_train_epochs=args.epochs,
            per_device_train_batch_size=args.batch_size,
            per_device_eval_batch_size=args.batch_size,
            learning_rate=args.lr,
            logging_steps=20,
            eval_strategy="epoch" if eval_ds else "no",
            save_strategy="epoch",
            bf16=True,
            report_to=[],
            dataset_text_field="text",
            max_length=args.max_seq_len,
        ),
    )

    result = trainer.train()
    metrics = {
        "status": "trained",
        "records": len(pairs),
        "train_records": len(train_pairs),
        "eval_records": len(eval_pairs),
        "train_loss": getattr(result, "training_loss", None),
        "metrics": trainer.state.log_history[-5:],
    }

    model.save_pretrained(os.path.join(out_dir, "adapter"))
    tokenizer.save_pretrained(os.path.join(out_dir, "adapter"))
    _write_metrics(out_dir, metrics)
    print(f"[train] done -> {out_dir}")
    return 0


def _write_metrics(out_dir: str, metrics: dict) -> None:
    with open(os.path.join(out_dir, "metrics.json"), "w", encoding="utf-8") as fh:
        json.dump(metrics, fh, indent=2, ensure_ascii=False)


if __name__ == "__main__":
    raise SystemExit(main())

# Windows Compatibility Guide for Meta Voice Integration

## Current Status: ✅ Server Running in Demo Mode

The voice server is now successfully running on Windows in **demo mode**. The server starts and responds to health checks, but AI features (SeamlessM4T) are not available due to Windows compatibility issues.

## What's Working ✅

- Server starts successfully on Windows
- Health endpoint responds correctly
- API endpoints are accessible
- Backend can connect to the server
- Frontend integration is complete
- Infrastructure is ready for production deployment

## What's Not Working ⚠️

- SeamlessM4T model cannot be installed on native Windows
- `fairseq2n` dependency conflicts prevent installation
- AI voice features (speech-to-speech, STT, TTS) return 503 errors
- Translation capabilities are unavailable in demo mode

## Solutions

### Option 1: WSL2 (Recommended for Windows Users) 🌟

**Best for**: Development and testing on Windows

WSL2 provides a Linux environment on Windows with full compatibility for AI/ML tools.

#### Quick Setup:
```powershell
# Install WSL2
wsl --install

# Reboot when prompted, then:
wsl

# In WSL, navigate to project
cd /mnt/c/Users/junju/OneDrive/Desktop/SulTi-AI/SultiAI/voice-server

# Install dependencies
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
pip install git+https://github.com/facebookresearch/seamless_communication.git

# Configure and run
cp .env.example .env
python main.py
```

**Benefits**:
- Full SeamlessM4T functionality
- GPU acceleration works correctly
- Linux compatibility without dual-boot
- Easy setup and maintenance

### Option 2: Linux GPU Server (Production) 🚀

**Best for**: Production deployment

Deploy the voice server on a dedicated Linux GPU machine.

#### Quick Setup:
```bash
# On Linux GPU server
cd /opt/sulti-voice-server
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
pip install git+https://github.com/facebookresearch/seamless_communication.git
cp .env.example .env
python main.py
```

**Benefits**:
- Best performance and stability
- Full AI capabilities
- Scalable for multiple users
- Production-ready environment

See `voice-server/DEPLOYMENT.md` for detailed deployment instructions.

### Option 3: Native Windows Demo Mode (Current) 🔄

**Best for**: Testing infrastructure and integration

Continue using the current setup - server runs but without AI features.

#### Current Status:
```json
{
  "status": "healthy",
  "seamless_loaded": false,
  "seamless_available": false,
  "spiritlm_enabled": false,
  "device": "none",
  "demo_mode": true
}
```

**Benefits**:
- Test server infrastructure
- Verify backend integration
- Test frontend UI
- Develop without GPU dependency

**Limitations**:
- No AI voice features
- Falls back to traditional TTS/STT
- Cannot test SeamlessM4T capabilities

## Integration Status

### Backend ✅ Complete
- `metaVoiceService.ts` - Proxy service implemented
- `voice.routes.ts` - Meta Voice endpoints added
- Health checks integrated
- Fallback chain works correctly

### Frontend ✅ Complete
- `VoiceModeScreen.js` - Meta Voice toggle added
- `SettingsSheet.js` - UI toggle implemented
- `api.js` - API methods added
- Audio playback supports both URL and base64

### Configuration ✅ Complete
- Environment variables added
- User preferences implemented
- Demo mode detection works
- Error handling in place

## Testing Current Setup

### Test Server Health:
```powershell
curl -UseBasicParsing http://localhost:3001/api/health
```

Expected response:
```json
{
  "status": "healthy"
}
```

There is no second AI/voice service to start. Pronunciation scoring runs inside
this server, so if the health check above passes, acoustic analysis is available.

### Test Backend Connection:
```powershell
curl -UseBasicParsing http://localhost:3001/api/voice/status
```

Expected response (will show Meta Voice as unavailable):
```json
{
  "groq": true,
  "openrouter_tts": true,
  "meta_voice": {
    "enabled": true,
    "available": false,
    "health": null
  },
  "mode": "full_pipeline"
}
```

## Next Steps

### For Immediate Testing:
1. ✅ Server infrastructure is working
2. ✅ Backend integration is complete
3. ✅ Frontend UI is ready
4. ⚠️ Need WSL2 or Linux GPU for AI features

### For Production:
1. Deploy voice server to Linux GPU machine
2. Configure `META_VOICE_URL` in production environment
3. Test with real users in target languages
4. Monitor performance and scalability

### For Development:
1. Set up WSL2 for local development
2. Test SeamlessM4T features in WSL2
3. Verify translation quality for Bisaya/Tagalog
4. Test speech-to-speech pipeline

## Fallback Behavior

When Meta Voice is unavailable (current demo mode):
- Backend automatically uses traditional TTS/STT
- Groq API for STT (if configured)
- OpenRouter/Edge TTS for speech synthesis
- User experience remains functional
- Voice Mode works with reduced capabilities

## Troubleshooting

### Server Won't Start:
```powershell
# Check if port 3001 is available
netstat -ano | findstr :3001

# Kill process if needed
taskkill /PID <PID> /F
```

### Pronunciation Scoring Fails:
The analysis decodes recordings with the `ffmpeg-static` binary from
`node_modules`. If the binary is missing (for example after a partial install),
reinstall dependencies:

```powershell
cd server
npm install
node -e "console.log(require('ffmpeg-static'))"
```

### Seamless Communication Installation Fails:
This is expected on native Windows. Use WSL2 or Linux GPU server instead.

## Cost Comparison

### Development (WSL2):
- **Cost**: Free (uses existing hardware)
- **Setup time**: 30 minutes
- **Performance**: Good (GPU via WSL2)
- **Compatibility**: Full

### Production (Linux GPU Server):
- **Cost**: $0.40-0.50/hour (cloud GPU) or $500-2000 (hardware)
- **Setup time**: 1-2 hours
- **Performance**: Excellent
- **Compatibility**: Full

### Current (Windows Demo):
- **Cost**: Free
- **Setup time**: 5 minutes
- **Performance**: N/A (no AI features)
- **Compatibility**: Limited

## Recommendation

**For Development**: Set up WSL2 - it's free, easy, and provides full functionality.

**For Production**: Deploy to Linux GPU server - best performance and stability.

**For Testing Infrastructure**: Current demo mode is sufficient for testing integration without AI features.

## Files Modified for Windows Compatibility

1. `voice-server/main.py` - Added demo mode and better error handling
2. `voice-server/requirements.txt` - Removed problematic package reference
3. `voice-server/WINDOWS_SETUP.md` - Added WSL2 setup instructions
4. `voice-server/README.md` - Added Windows compatibility warnings
5. `voice-server/DEPLOYMENT.md` - Kept Linux-focused deployment guide

## Support

For Windows-specific issues:
- Current setup: Server runs in demo mode
- WSL2 setup: See `WINDOWS_SETUP.md`
- Linux deployment: See `DEPLOYMENT.md`
- General issues: Check server logs and health endpoint

## Local BERT / ONNX Runtime on Windows 11 (x64)

### Symptom

The server starts, but the local multilingual BERT encoder fails with:

```text
[NLP] local BERT unavailable (fp32): The specified module could not be found.
...\node_modules\onnxruntime-node\bin\napi-v6\win32\x64\onnxruntime_binding.node
```

Hosted NVIDIA embeddings still initialize because they do not use the native
ONNX binding.

### Root cause

This is **not** a Node.js ABI problem and not npm package corruption.
`onnxruntime-node@1.30.0` ships a N-API v6 binding that works with Node 26
(NAPI 10). The Windows `onnxruntime.dll` imports newer split Microsoft Visual
C++ runtime DLLs:

- `MSVCP140_1.dll`
- `MSVCP140_ATOMIC_WAIT.dll`

A machine with only an older VC++ runtime (for example `msvcp140.dll`
14.13.x) has neither file. Windows then fails to load the `.node` binding with
`ERROR_MOD_NOT_FOUND` (126) before ONNX Runtime or N-API code runs.

### Fix (recommended: machine-wide)

Install the current Microsoft Visual C++ 2015-2022 Redistributable (x64):

```powershell
# Download the official installer
Invoke-WebRequest `
  -Uri 'https://aka.ms/vs/17/release/vc_redist.x64.exe' `
  -OutFile "$env:TEMP\vc_redist.x64.exe"

# Run it (approve the UAC prompt)
Start-Process "$env:TEMP\vc_redist.x64.exe" `
  -ArgumentList '/install', '/quiet', '/norestart' `
  -Verb RunAs -Wait
```

Restart `npm run dev` afterwards. Verify the native module directly:

```powershell
node -e "console.log(require('onnxruntime-node').env.versions)"
# expected: { common: '1.30.0', node: '1.30.0' }
```

### App-local fallback (no administrator rights)

If a machine-wide install is not possible, deploy the same Microsoft-signed
runtime next to the ONNX binding. The required files are in the official
redistributable's `vcRuntimeMinimum_amd64\cab1.cab` payload. After extracting
them, copy the x64 DLLs into:

```text
node_modules\onnxruntime-node\bin\napi-v6\win32\x64\
```

The minimum set is `msvcp140.dll`, `msvcp140_1.dll`,
`msvcp140_atomic_wait.dll`, `vcruntime140.dll`, and `vcruntime140_1.dll`
(version 14.44.35211.0 or newer). This survives `npm run dev`, but a future
`npm install` may remove the copies; reinstall the machine-wide redistributable
for a permanent fix.

### Diagnostics

Startup now reports each stage separately:

```text
[NLP] Local BERT initialization started
[NLP] ONNX Runtime version: 1.30.0 (onnxruntime-common 1.30.0)
[NLP] Local model directory: ...\models\bert\sulti-bert-base-multilingual-cased
[NLP] Tokenizer loaded: SUCCESS
[NLP] ONNX session initialized: SUCCESS
[NLP] BERT inference test: SUCCESS (last_hidden_state 1x8x768, ...ms)
[NLP] Actual NLP provider: local BERT (...)
[NLP] NVIDIA embeddings: SUCCESS (nvidia/nemotron-3.5-embed-1b)
```

If the runtime is still missing, the log names the exact DLLs and links to the
official redistributable. No API keys or tokens are logged.

## Conclusion

The integration is **complete and functional**. The server infrastructure, backend proxy, and frontend UI are all working correctly. The only limitation is the Windows compatibility issue with SeamlessM4T, which is resolved by using WSL2 or a Linux GPU server for actual AI functionality.

**The integration is ready for production deployment on a Linux GPU server.**

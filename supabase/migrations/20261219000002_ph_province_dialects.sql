-- Reference baseline: dominant Philippine dialects per province.
-- Used as Layer-2 fallback on the Dialect Map when a province has no live
-- user reports yet. Sources: PSA/known linguistic geography — display-only,
-- clearly labeled "Baseline dialect" in the UI (never mixed with live counts).

create table if not exists public.ph_province_dialects (
  province text primary key,
  region text not null default '',
  primary_dialect text not null,
  secondary_dialect text,
  sample_greeting text
);

insert into public.ph_province_dialects (province, region, primary_dialect, secondary_dialect, sample_greeting) values
-- NCR & Metro Manila
('Manila','NCR','tagalog','english','Magandang umaga!'),
('Quezon City','NCR','tagalog','english','Kumusta ka?'),
('Makati','NCR','tagalog','english','Hello! Kumusta?'),
('Pasig','NCR','tagalog','english','Magandang hapon!'),
('Mandaluyong City','NCR','tagalog','english','Kumusta!'),
('San Juan','NCR','tagalog','english','Magandang araw!'),
('Taguig','NCR','tagalog','english','Kumusta po!'),
('Paranaque','NCR','tagalog','english','Magandang umaga po!'),
('Las Pinas','NCR','tagalog','english','Kumusta!'),
('Pasay','NCR','tagalog','english','Hi! Kumusta ka?'),
('Caloocan','NCR','tagalog','cebuano','Magandang umaga!'),
('Malabon','NCR','tagalog','cebuano','Kumusta!'),
('Valenzuela','NCR','tagalog','cebuano','Magandang araw!'),
('Navotas','NCR','tagalog','cebuano','Kumusta ka?'),
('Pateros','NCR','tagalog','cebuano','Magandang hapon!'),
-- Region I (Ilocos)
('Ilocos Norte','Region I (Ilocos Region)','ilocano','english','Naimbag a bigat!'),
('Ilocos Sur','Region I (Ilocos Region)','ilocano','english','Naimbag a bigat!'),
('La Union','Region I (Ilocos Region)','ilocano','tagalog','Naimbag a bigat!'),
('Abra','Region I (Ilocos Region)','ilocano','english','Naimbag a bigat!'),
('Apayao','Region I (Ilocos Region)','ilocano','english','Naimbag a bigat!'),
('Benguet','Region I (Ilocos Region)','ilocano','english','Naimbag a bigat!'),
('Ifugao','Region I (Ilocos Region)','ilocano','english','Naimbag a bigat!'),
('Mountain Province','Region I (Ilocos Region)','ilocano','english','Naimbag a bigat!'),
-- Region II (Cagayan Valley)
('Cagayan','Region II (Cagayan Valley)','ilocano','english','Naimbag a bigat!'),
('Isabela','Region II (Cagayan Valley)','ilocano','english','Naimbag a bigat!'),
('Batanes','Region II (Cagayan Valley)','ilocano','english','Naimbag a bigat!'),
('Quirino','Region II (Cagayan Valley)','ilocano','english','Naimbag a bigat!'),
-- Region III (Central Luzon)
('Pampanga','Region III (Central Luzon)','kapampangan','tagalog','Mayap a aldo!'),
('Tarlac','Region III (Central Luzon)','kapampangan','tagalog','Mayap a aldo!'),
('Bulacan','Region III (Central Luzon)','tagalog','kapampangan','Magandang umaga!'),
('Nueva Ecija','Region III (Central Luzon)','tagalog','ilocano','Magandang umaga!'),
('Bataan','Region III (Central Luzon)','kapampangan','tagalog','Mayap a aldo!'),
('Zambales','Region III (Central Luzon)','tagalog','kapampangan','Magandang umaga!'),
('Olongapo','Region III (Central Luzon)','tagalog','kapampangan','Kumusta!'),
('Angeles','Region III (Central Luzon)','kapampangan','tagalog','Mayap a aldo!'),
('Baguio','Region I (Cordillera)','ilocano','english','Naimbag a bigat!'),
('Santiago','Region II (Cagayan Valley)','ilocano','english','Naimbag a bigat!'),
('Naga','Region V (Bicol Region)','bicolano','english','Marhay na aga!'),
-- Region IV-A (CALABARZON)
('Batangas','Region IV-A (CALABARZON)','tagalog','english','Magandang umaga!'),
('Cavite','Region IV-A (CALABARZON)','tagalog','english','Kumusta ka?'),
('Laguna','Region IV-A (CALABARZON)','tagalog','english','Magandang hapon!'),
('Rizal','Region IV-A (CALABARZON)','tagalog','english','Kumusta!'),
('Lucena','Region IV-A (CALABARZON)','tagalog','bicolano','Magandang umaga!'),
-- Region IV-B (MIMAROPA)
('Mindoro Occidental','Region IV-B (MIMAROPA)','tagalog','english','Magandang umaga!'),
('Mindoro Oriental','Region IV-B (MIMAROPA)','tagalog','english','Magandang umaga!'),
('Marinduque','Region IV-B (MIMAROPA)','tagalog','english','Magandang araw!'),
('Romblon','Region IV-B (MIMAROPA)','tagalog','cebuano','Magandang umaga!'),
('Palawan','Region IV-B (MIMAROPA)','cebuano','tagalog','Maayong buntag!'),
('Puerto Princesa','Region IV-B (MIMAROPA)','cebuano','tagalog','Maayong buntag!'),
-- Region V (Bicol)
('Albay','Region V (Bicol Region)','bicolano','english','Marhay na aga!'),
('Camarines Norte','Region V (Bicol Region)','bicolano','english','Marhay na aga!'),
('Camarines Sur','Region V (Bicol Region)','bicolano','english','Marhay na aga!'),
('Sorsogon','Region V (Bicol Region)','bicolano','english','Marhay na aga!'),
('Masbate','Region V (Bicol Region)','bicolano','waray','Marhay na aga!'),
('Catanduanes','Region V (Bicol Region)','bicolano','english','Marhay na aga!'),
-- Region VI (Western Visayas)
('Aklan','Region VI (Western Visayas)','hiligaynon','cebuano','Maayong aga!'),
('Antique','Region VI (Western Visayas)','hiligaynon','cebuano','Maayong aga!'),
('Iloilo','Region VI (Western Visayas)','hiligaynon','cebuano','Maayong aga!'),
('Capiz','Region VI (Western Visayas)','hiligaynon','cebuano','Maayong aga!'),
('Bacolod','Region VI (Western Visayas)','hiligaynon','cebuano','Maayong aga!'),
('Negros Occidental','Region VI (Western Visayas)','hiligaynon','cebuano','Maayong aga!'),
('Negros Oriental','Region VII (Central Visayas)','cebuano','hiligaynon','Maayong buntag!'),
('Guimaras','Region VI (Western Visayas)','hiligaynon','cebuano','Maayong aga!'),
-- Region VII (Central Visayas)
('Cebu','Region VII (Central Visayas)','cebuano','english','Maayong buntag!'),
('Mandaue','Region VII (Central Visayas)','cebuano','english','Kumusta ka?'),
('Lapu-Lapu','Region VII (Central Visayas)','cebuano','english','Maayong buntag!'),
('Bohol','Region VII (Central Visayas)','cebuano','english','Maayong buntag!'),
('Siquijor','Region VII (Central Visayas)','cebuano','english','Maayong buntag!'),
-- Region VIII (Eastern Visayas)
('Leyte','Region VIII (Eastern Visayas)','waray','cebuano','Maayong aga!'),
('Tacloban','Region VIII (Eastern Visayas)','waray','cebuano','Maayong aga!'),
('Ormoc','Region VIII (Eastern Visayas)','waray','cebuano','Maayong aga!'),
('Biliran','Region VIII (Eastern Visayas)','waray','cebuano','Maayong aga!'),
('Eastern Samar','Region VIII (Eastern Visayas)','waray','cebuano','Maayong aga!'),
('Northern Samar','Region VIII (Eastern Visayas)','waray','cebuano','Maayong aga!'),
('Samar','Region VIII (Eastern Visayas)','waray','cebuano','Maayong aga!'),
-- Region IX (Zamboanga Peninsula)
('Zamboanga','Region IX (Zamboanga Peninsula)','chavacano','cebuano','Buen dias!'),
('Zamboanga del Norte','Region IX (Zamboanga Peninsula)','cebuano','chavacano','Maayong buntag!'),
('Zamboanga del Sur','Region IX (Zamboanga Peninsula)','cebuano','chavacano','Maayong buntag!'),
('Zamboanga Sibugay','Region IX (Zamboanga Peninsula)','cebuano','chavacano','Maayong buntag!'),
('Basilan','Region IX (Zamboanga Peninsula)','tausug','chavacano','Maayong aga!'),
-- Region X (Northern Mindanao)
('Lanao del Norte','Region X (Northern Mindanao)','cebuano','maranao','Maayong buntag!'),
('Lanao del Sur','Region X (Northern Mindanao)','maranao','cebuano','Maayong aga!'),
('Bukidnon','Region X (Northern Mindanao)','cebuano','english','Maayong buntag!'),
('Camiguin','Region X (Northern Mindanao)','cebuano','english','Maayong buntag!'),
('Cagayan de Oro','Region X (Northern Mindanao)','cebuano','english','Maayong buntag!'),
('Iligan','Region X (Northern Mindanao)','cebuano','maranao','Maayong buntag!'),
-- Region XI (Davao)
('Davao','Region XI (Davao Region)','cebuano','english','Maayong buntag!'),
('Davao del Norte','Region XI (Davao Region)','cebuano','english','Maayong buntag!'),
('Davao del Sur','Region XI (Davao Region)','cebuano','english','Maayong buntag!'),
('Davao Occidental','Region XI (Davao Region)','cebuano','english','Maayong buntag!'),
('Davao Oriental','Region XI (Davao Region)','cebuano','english','Maayong buntag!'),
('Compostela Valley','Region XI (Davao Region)','cebuano','english','Maayong buntag!'),
('General Santos','Region XII (SOCCSKSARGEN)','cebuano','english','Maayong buntag!'),
('South Cotabato','Region XII (SOCCSKSARGEN)','cebuano','english','Maayong buntag!'),
('Sarangani','Region XII (SOCCSKSARGEN)','cebuano','english','Maayong buntag!'),
-- Region XII (SOCCSKSARGEN)
('Maguindanao','Region XII (SOCCSKSARGEN)','maguindanaon','cebuano','Maayong aga!'),
('Cotabato','Region XII (SOCCSKSARGEN)','maguindanaon','cebuano','Maayong aga!'),
('Sultan Kudarat','Region XII (SOCCSKSARGEN)','cebuano','maguindanaon','Maayong buntag!'),
-- Region XIII (Caraga)
('Agusan del Norte','Region XIII (Caraga)','cebuano','english','Maayong buntag!'),
('Agusan del Sur','Region XIII (Caraga)','cebuano','english','Maayong buntag!'),
('Surigao del Norte','Region XIII (Caraga)','cebuano','english','Maayong buntag!'),
('Surigao del Sur','Region XIII (Caraga)','cebuano','english','Maayong buntag!'),
('Dinagat Islands','Region XIII (Caraga)','cebuano','english','Maayong buntag!'),
('Butuan','Region XIII (Caraga)','cebuano','english','Maayong buntag!'),
-- BARMM
('Sulu','BARMM','tausug','english','Maayong aga!'),
('Tawi-Tawi','BARMM','tausug','chavacano','Maayong aga!')
on conflict (province) do nothing;

alter table public.ph_province_dialects enable row level security;
-- Read-only reference data: allow authenticated + anon read via the API
-- service role; no public write policies.

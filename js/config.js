/* ==========================================================================
   config.js — ការភ្ជាប់ PostgreSQL (Supabase)
   --------------------------------------------------------------------------
   យកពី Supabase Dashboard → Project Settings → API (ឬ Data API)៖
     • Project URL        → supabaseUrl
     • anon / public key  → supabaseAnonKey
   anon key អាចដាក់ជាសាធារណៈបាន ព្រោះទិន្នន័យការពារដោយ Row Level Security
   (មានតែបុគ្គលិកដែល Login ទើបចូលបាន)។ កុំដាក់ service_role key នៅទីនេះ!

   បើទុកទទេ កម្មវិធីនឹងរក្សាទុកក្នុង browser (localStorage) ជំនួសវិញ។
   ========================================================================== */
window.PARKING_CONFIG = {
  supabaseUrl: 'https://vcmjovklosqhkqbnheux.supabase.co',
  supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZjbWpvdmtsb3NxaGtxYm5oZXV4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU5NDQzNTMsImV4cCI6MjExMTUyMDM1M30.pFem4khPrvojjBe_md3kAHxde6pC5dmjjSXlk-eBR6M'
};

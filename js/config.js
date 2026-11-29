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
  supabaseUrl: '',       // ឧ. 'https://abcdefghijklm.supabase.co'
  supabaseAnonKey: ''    // ឧ. 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9....'
};

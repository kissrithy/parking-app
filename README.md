# កម្មវិធីគ្រប់គ្រងចំណតផ្ញើម៉ូតូ និងឡាន
Parking management app for motorbikes and cars (Khmer UI)

## រចនាសម្ព័ន្ធគម្រោង / Project structure
```
parking-app/
├── index.html      រចនាសម្ព័ន្ធទំព័រ (HTML) + SVG icons
├── css/style.css   រចនាប័ទ្ម ពណ៌ (light/dark) និង responsive
├── js/app.js       តក្កវិជ្ជា៖ គណនាតម្លៃ រក្សាទុក បង្ហាញ ព្រឹត្តិការណ៍
├── js/config.js    Supabase URL + anon key (ការភ្ជាប់ PostgreSQL)
├── supabase/schema.sql  តារាង PostgreSQL, សុវត្ថិភាព, Realtime, view ចំណូល
└── README.md
```

## របៀបដំណើរការ / How to run
1. ពន្លាឯកសារ zip
2. បើក `index.html` ក្នុង Chrome / Edge / Firefox (ចុចទ្វេដង)
3. មិនចាំបាច់ដំឡើងអ្វីទាំងអស់។ ត្រូវការអ៊ីនធឺណិតតែសម្រាប់ទាញពុម្ពអក្សរ Google Fonts ប៉ុណ្ណោះ

ឬដាក់លើ web hosting ណាមួយ (GitHub Pages, Netlify, cPanel) ដោយ upload folder ទាំងមូល។

## មុខងារ / Features
- ទទួលចូល៖ ជ្រើសម៉ូតូ/ឡាន, ផ្លាកលេខ, កំណត់សម្គាល់ → ចេញលេខសំបុត្រ (M/C + ថ្ងៃ + ៤ ខ្ទង់)
- ឲ្យចេញ៖ ស្វែងរកតាមលេខសំបុត្រ/ផ្លាកលេខ → គណនាតម្លៃស្វ័យប្រវត្តិ → ទទួលប្រាក់
- បាត់សំបុត្រ (បូកប្រាក់ពិន័យ), ប៊ូតុង «មិនធ្វើវិញ»
- តារាងយានកំពុងផ្ញើ (ក្រហមពេលលើស ២៤ ម៉ោង)
- របាយការណ៍ចំណូលប្រចាំថ្ងៃ, ក្រាហ្វ ៧ ថ្ងៃ, ចម្លង CSV ទៅ Excel
- កំណត់តម្លៃ និងចំណុះ

## ច្បាប់គិតតម្លៃ / Pricing rule (`fee()` ក្នុង app.js)
| ករណី | តម្លៃ |
|---|---|
| ក្នុង `hours` ម៉ោងដំបូង | `base` |
| លើស | `base + ceil(ម៉ោងលើស) × extra` |
| មាន `cap` | ថ្ងៃពេញ × `cap` + ម៉ោងសល់ (មិនលើស `cap`) |
| បាត់សំបុត្រ | + `lost` |

## ការភ្ជាប់ PostgreSQL (Supabase) / Connect PostgreSQL
GitHub Pages ដំណើរការតែឯកសារ static ដូច្នេះកម្មវិធីភ្ជាប់ PostgreSQL តាមរយៈ **Supabase**
(PostgreSQL hosting ឥតគិតថ្លៃ មាន API, Login និង Realtime)។

1. បង្កើតគណនី និង **New project** នៅ https://supabase.com (ជ្រើស region **Singapore**)
2. **SQL Editor → New query** → បិទភ្ជាប់ `supabase/schema.sql` ទាំងមូល → **Run**
3. **Authentication → Users → Add user** → បង្កើតគណនីបុគ្គលិក (email + password, ធីក Auto confirm)
4. **Authentication → Sign In / Providers** → បិទ **Allow new users to sign up** (កុំឲ្យអ្នកខាងក្រៅចុះឈ្មោះ)
5. **Project Settings → API** → ចម្លង **Project URL** និង **anon public key** ទៅក្នុង `js/config.js`
6. Commit + push → GitHub Pages ធ្វើបច្ចុប្បន្នភាពក្នុង 1–2 នាទី

| តារាង | ខ្លឹមសារ |
|---|---|
| `tickets` | សំបុត្រមួយជួរក្នុងមួយការផ្ញើ (ម៉ោងចូល/ចេញ ប្រាក់ បាត់សំបុត្រ បុគ្គលិក) |
| `settings` | តម្លៃ និងចំណុះ (jsonb, id = 1) |
| `daily_revenue` (view) | ចំណូលប្រចាំថ្ងៃតាមប្រភេទ (ម៉ោងកម្ពុជា) |

សុវត្ថិភាព៖ Row Level Security អនុញ្ញាតតែអ្នកដែល Login ទេ។ `anon key` ដាក់ក្នុង GitHub បាន
ប៉ុន្តែ **កុំដាក់ `service_role` key** ឬពាក្យសម្ងាត់ database ក្នុង repo ជាដាច់ខាត។

បើ `js/config.js` ទុកទទេ កម្មវិធីប្រើ `localStorage` (ទិន្នន័យនៅតែក្នុង browser នោះ)។

## ប្តូររូបរាង / Customise
- ពណ៌មេ៖ `--yel` ក្នុង `css/style.css`
- ឈ្មោះហាង៖ `<b>ចំណតផ្ញើម៉ូតូ និងឡាន</b>` ក្នុង `index.html`
- តម្លៃដើម៖ `DEF` នៅខាងលើ `js/app.js`

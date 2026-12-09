/*
  StudentX TikTok Style Filters
  This file holds all camera filters for video recording.
*/
const sxFilterCatalog = [
  {id: 'none', name: 'None', css: 'none', swatch: 'linear-gradient(135deg, #ffffff, #cccccc)'},
  {id: 'v1', name: 'V1', css: 'contrast(1.1) saturate(1.3) brightness(1.05)', swatch: 'linear-gradient(135deg, #ff7e5f, #feb47b)'},
  {id: 'v2', name: 'V2', css: 'contrast(1.2) saturate(1.5) brightness(1.1)', swatch: 'linear-gradient(135deg, #ff6a00, #ee0979)'},
  {id: 'b6', name: 'B6', css: 'grayscale(1) contrast(1.2) brightness(1.1)', swatch: 'linear-gradient(135deg, #000000, #434343)'},
  {id: 'b5', name: 'B5', css: 'grayscale(1) contrast(1.3) brightness(0.95)', swatch: 'linear-gradient(135deg, #232526, #414345)'},
  {id: 'g1', name: 'G1', css: 'sepia(0.3) saturate(1.4) brightness(1.1) hue-rotate(-10deg)', swatch: 'linear-gradient(135deg, #d4fc79, #96e6a1)'},
  {id: 'g3', name: 'G3', css: 'sepia(0.4) saturate(1.6) brightness(1.15) hue-rotate(-15deg)', swatch: 'linear-gradient(135deg, #f6d365, #fda085)'},
  {id: 'r1', name: 'R1', css: 'saturate(1.2) hue-rotate(300deg) brightness(1.1)', swatch: 'linear-gradient(135deg, #ff9a9e, #fecfef)'},
  {id: 'r2', name: 'R2', css: 'sepia(0.2) saturate(1.5) hue-rotate(320deg) brightness(1.1)', swatch: 'linear-gradient(135deg, #ee9ca7, #ffdde1)'},
  {id: 'vibe', name: 'Vibe', css: 'contrast(1.1) saturate(1.2) hue-rotate(10deg) brightness(1.05)', swatch: 'linear-gradient(135deg, #a18cd1, #fbc2eb)'},
  {id: 'cinema', name: 'Cinema', css: 'contrast(1.3) saturate(0.8) brightness(0.9)', swatch: 'linear-gradient(135deg, #434343, #000000)'},
  {id: 'vintage', name: 'Vintage', css: 'sepia(0.5) contrast(0.9) brightness(1.1)', swatch: 'linear-gradient(135deg, #704214, #c9a584)'},
  {id: 'aesthetic', name: 'Aesthetic', css: 'saturate(1.2) contrast(1.1) brightness(1.05) sepia(0.1)', swatch: 'linear-gradient(135deg, #ffecd2, #fcb69f)'},
  {id: 'cool', name: 'Cool', css: 'hue-rotate(180deg) saturate(1.2)', swatch: 'linear-gradient(135deg, #2980b9, #6dd5fa)'}
];

let sxCurrentFilter = 'none';

function renderFilters() {
  const strip = document.getElementById('sxFilterStrip');
  if (!strip) return;
  strip.innerHTML = sxFilterCatalog.map(f => `
    <div class="sx-filter-item ${sxCurrentFilter === f.id ? 'active' : ''}" onclick="setFilter('${f.id}', this)">
      <div class="sx-filter-thumb" style="background:${f.swatch}; filter:${f.css};"></div>
      <span class="sx-filter-name">${f.name}</span>
    </div>
  `).join('');
}

function setFilter(id, el) {
  sxCurrentFilter = id;
  document.querySelectorAll('.sx-filter-item').forEach(i => i.classList.remove('active'));
  if (el) el.classList.add('active');
}

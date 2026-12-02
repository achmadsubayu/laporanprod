// 1. GANTI dengan URL Web App hasil Deploy Apps Script (berakhiran /exec)
const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyCnZG4_2i4s42xE0fpU1aey-ml_srFy-hzy_KB0Yx2L-Hm1SBLl4Ceqp3rM5fNx3SOBA/exec';

// 2. Link TSV publik Anda sebagai cadangan pembacaan data
const TSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vScUgH0EB3WkYFi_1xAUahquFIxkI5vXwbAxqMtpSWZrZ75y6p4EoQCGz5EZLFFkUM7bX7Hs0NuUXaU/pub?gid=0&single=true&output=tsv';

const form = document.getElementById('productionForm');
const submitBtn = document.getElementById('submitBtn');
const alertBox = document.getElementById('alertBox');
const tableBody = document.getElementById('tableBody');
const searchInput = document.getElementById('searchInput');
const refreshBtn = document.getElementById('refreshBtn');
const statusBadge = document.getElementById('statusBadge');
const tanggalInput = document.getElementById('tanggal');

let allRows = [];

// Set tanggal hari ini secara otomatis
function setTodayDate() {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  tanggalInput.value = `${yyyy}-${mm}-${dd}`;
}

function showAlert(message, type) {
  alertBox.textContent = message;
  alertBox.className = `alert ${type}`;
  setTimeout(() => {
    alertBox.classList.add('hidden');
  }, 5000);
}

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isScriptConfigured() {
  return APPS_SCRIPT_URL && APPS_SCRIPT_URL.startsWith('https://script.google.com/');
}

// Render tabel (data terbaru ditampilkan di urutan paling atas)
function renderTable(rows) {
  if (!rows.length) {
    tableBody.innerHTML = '<tr><td colspan="7" class="empty-state">Belum ada data laporan produksi.</td></tr>';
    return;
  }

  const reversed = [...rows].reverse();
  tableBody.innerHTML = reversed.map(row => `
    <tr>
      <td>${escapeHtml(row.tanggal)}</td>
      <td>${escapeHtml(row.mesin)}</td>
      <td>${escapeHtml(row.shift)}</td>
      <td>${escapeHtml(row.operator)}</td>
      <td>${escapeHtml(row.helper)}</td>
      <td>${escapeHtml(row.produk)}</td>
      <td>${escapeHtml(row.nama_produk_target)}</td>
    </tr>
  `).join('');
}

// Ambil data dari Apps Script (real-time) atau fallback ke TSV
async function loadData() {
  statusBadge.textContent = 'Memuat data...';
  try {
    if (isScriptConfigured()) {
      const res = await fetch(APPS_SCRIPT_URL);
      const json = await res.json();
      if (json.status === 'success') {
        allRows = json.data || [];
      } else {
        throw new Error(json.message || 'Gagal membaca data dari Apps Script');
      }
    } else {
      // Fallback baca dari link TSV jika Apps Script belum dipasang
      const res = await fetch(`${TSV_URL}&t=${Date.now()}`);
      const text = await res.text();
      const lines = text.trim().split(/\r?\n/);

      allRows = lines.slice(1)
        .filter(line => line.trim() !== '')
        .map(line => {
          const cols = line.split('\t');
          return {
            tanggal: cols[0] || '',
            mesin: cols[1] || '',
            shift: cols[2] || '',
            operator: cols[3] || '',
            helper: cols[4] || '',
            produk: cols[5] || '',
            nama_produk_target: cols[6] || ''
          };
        });
    }

    filterAndRender();
    statusBadge.textContent = `Total: ${allRows.length} data`;
  } catch (err) {
    console.error(err);
    tableBody.innerHTML = '<tr><td colspan="7" class="empty-state">Gagal memuat data. Cek koneksi atau URL Apps Script.</td></tr>';
    statusBadge.textContent = 'Gagal memuat';
  }
}

function filterAndRender() {
  const keyword = searchInput.value.trim().toLowerCase();
  if (!keyword) {
    renderTable(allRows);
    return;
  }

  const filtered = allRows.filter(row =>
    Object.values(row).some(val => String(val).toLowerCase().includes(keyword))
  );
  renderTable(filtered);
}

// Kirim data form ke Google Sheets via Apps Script
form.addEventListener('submit', async (e) => {
  e.preventDefault();

  if (!isScriptConfigured()) {
    showAlert('Tempel dulu URL Web App Apps Script pada variabel APPS_SCRIPT_URL di file script.js.', 'error');
    return;
  }

  const payload = {
    tanggal: document.getElementById('tanggal').value.trim(),
    mesin: document.getElementById('mesin').value.trim(),
    shift: document.getElementById('shift').value.trim(),
    operator: document.getElementById('operator').value.trim(),
    helper: document.getElementById('helper').value.trim(),
    produk: document.getElementById('produk').value.trim(),
    nama_produk_target: document.getElementById('nama_produk_target').value.trim()
  };

  submitBtn.disabled = true;
  submitBtn.textContent = 'Menyimpan...';

  try {
    // Menggunakan text/plain agar terhindar dari blokir CORS preflight di Apps Script
    const response = await fetch(APPS_SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });

    const result = await response.json();

    if (result.status === 'success') {
      showAlert(result.message, 'success');
      form.reset();
      setTodayDate();
      await loadData();
    } else {
      showAlert(result.message || 'Terjadi kesalahan saat menyimpan.', 'error');
    }
  } catch (err) {
    console.error(err);
    showAlert('Gagal mengirim data. Pastikan deploy Apps Script aksesnya "Siapa saja".', 'error');
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Simpan ke Spreadsheet';
  }
});

searchInput.addEventListener('input', filterAndRender);
refreshBtn.addEventListener('click', loadData);

// Inisialisasi saat halaman dibuka
setTodayDate();
loadData();

const SPREADSHEET_ID = '19i1SnvwJshWzeHhip8SN8zScKc2hWO8H0rCTeeqbuFs';
const SHEET_NAME = 'Sheet1';

// Konfigurasi Fonnte
const FONNTE_TOKEN = 'v2RNWqD9WKavPocTVkeP';
const WA_GROUP_ID = '120363429678277318@g.us';

function getSheet() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    throw new Error('Sheet "' + SHEET_NAME + '" tidak ditemukan.');
  }
  return sheet;
}

// Format pesan WhatsApp yang dikirim ke grup
function formatMessageWA(data) {
  return [
    '*LAPORAN PRODUKSI BARU*',
    '--------------------------------',
    `*Tanggal:* ${data.tanggal || '-'}`,
    `*Mesin:* ${data.mesin || '-'}`,
    `*Shift:* ${data.shift || '-'}`,
    `*Operator:* ${data.operator || '-'}`,
    `*Helper:* ${data.helper || '-'}`,
    `*Produk:* ${data.produk || '-'}`,
    `*Nama Produk Target:* ${data.nama_produk_target || '-'}`,
    '--------------------------------',
    '_Data otomatis tersimpan di Google Sheets._'
  ].join('\n');
}

// Kirim pesan ke grup WA melalui API Fonnte
function kirimWhatsApp(data) {
  const url = 'https://api.fonnte.com/send';
  const options = {
    method: 'post',
    headers: {
      'Authorization': FONNTE_TOKEN
    },
    payload: {
      'target': WA_GROUP_ID,
      'message': formatMessageWA(data)
    },
    muteHttpExceptions: true
  };

  try {
    const res = UrlFetchApp.fetch(url, options);
    const resText = res.getContentText();
    const resJson = JSON.parse(resText);

    if (resJson.status === true) {
      return { sent: true, detail: resJson.detail || 'Terkirim' };
    }
    return { sent: false, detail: resJson.reason || resText };
  } catch (err) {
    return { sent: false, detail: err.toString() };
  }
}

// Mengambil data terbaru secara real-time untuk tabel website
function doGet() {
  try {
    const sheet = getSheet();
    const values = sheet.getDataRange().getDisplayValues();

    if (values.length <= 1) {
      return createJsonResponse({ status: 'success', data: [] });
    }

    const rows = values.slice(1)
      .filter(row => row.some(cell => cell.trim() !== ''))
      .map(row => ({
        tanggal: row[0] || '',
        mesin: row[1] || '',
        shift: row[2] || '',
        operator: row[3] || '',
        helper: row[4] || '',
        produk: row[5] || '',
        nama_produk_target: row[6] || ''
      }));

    return createJsonResponse({ status: 'success', data: rows });
  } catch (err) {
    return createJsonResponse({ status: 'error', message: err.toString() });
  }
}

// Menerima data form, simpan ke Sheet1, lalu kirim ke Grup WA
function doPost(e) {
  const lock = LockService.getScriptLock();

  try {
    let data = {};
    if (e.postData && e.postData.contents) {
      data = JSON.parse(e.postData.contents);
    } else if (e.parameter) {
      data = e.parameter;
    }

    // 1. Simpan ke Spreadsheet (pakai lock agar input bersamaan tidak bentrok)
    lock.waitLock(15000);
    const sheet = getSheet();
    sheet.appendRow([
      data.tanggal || '',
      data.mesin || '',
      data.shift || '',
      data.operator || '',
      data.helper || '',
      data.produk || '',
      data.nama_produk_target || ''
    ]);
    lock.releaseLock();

    // 2. Kirim notifikasi laporan ke Grup WA via Fonnte
    const waResult = kirimWhatsApp(data);

    if (waResult.sent) {
      return createJsonResponse({
        status: 'success',
        wa_status: 'success',
        message: 'Data berhasil disimpan ke Spreadsheet & terkirim ke Grup WA!'
      });
    }

    return createJsonResponse({
      status: 'success',
      wa_status: 'failed',
      message: 'Data tersimpan di Spreadsheet, tapi WA gagal terkirim: ' + waResult.detail
    });
  } catch (err) {
    return createJsonResponse({
      status: 'error',
      message: 'Gagal menyimpan data: ' + err.toString()
    });
  } finally {
    if (lock.hasLock()) {
      lock.releaseLock();
    }
  }
}

function createJsonResponse(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

// Jalankan fungsi ini SEKALI di editor untuk memberi izin koneksi eksternal & tes kirim WA
function testKirimWA() {
  const hasil = kirimWhatsApp({
    tanggal: '2026-12-02',
    mesin: 'Tes Koneksi',
    shift: 'Shift 1',
    operator: 'Admin',
    helper: '-',
    produk: 'Tes Produk',
    nama_produk_target: 'Tes Target'
  });
  Logger.log(hasil);
}

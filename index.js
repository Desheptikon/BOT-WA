const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');

// --- MEMORI TIMER ---
// Map ini menyimpan timer yang sedang berjalan untuk setiap kontak.
// Key: Nomor HP (ID), Value: ID Timer
const pendingTimers = new Map();

const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: {
        headless: true,
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-accelerated-2d-canvas',
            '--no-first-run',
            '--no-zygote',
            '--disable-gpu'
        ],
    },
    loadingScreen: false,
    qrMaxRetries: 3
});

client.on('qr', (qr) => {
    console.log('Scan QR Code di bawah ini:');
    qrcode.generate(qr, { small: true });
});

client.on('ready', () => {
    console.log('✅ BOT AKTIF!');
    console.log('Mode: Tunggu 3 menit. Jika Owner membalas, bot BATAL kirim.');
});

client.on('disconnected', (reason) => {
    console.log('⚠️ TERPUTUS:', reason);
    client.initialize();
});

// --- 1. LOGIKA PESAN MASUK (Memicu Timer) ---
client.on('message', async message => {
    try {
        // Filter dasar
        if (message.from === 'status@broadcast') return;
        const chat = await message.getChat();
        if (chat.isGroup) return;

        const senderId = message.from;

        // Cek apakah sudah ada timer berjalan untuk orang ini?
        if (pendingTimers.has(senderId)) {
            // Jika sudah ada timer berjalan, kita biarkan saja (jangan reset, jangan bikin baru).
            // Kita tunggu timer pertama selesai atau dibatalkan owner.
            return;
        }

        const senderName = message._data.notifyName || senderId;
        console.log(`⏳ Pesan masuk dari ${senderName}. Timer 3 menit dimulai...`);

        // --- MULAI TIMER 3 MENIT ---
        const timerId = setTimeout(async () => {
            try {
                // 1. Kirim status mengetik
                await chat.sendStateTyping();

                // 2. Tunggu 3 detik (simulasi ngetik)
                setTimeout(async () => {
                    // Cek sekali lagi apakah timer masih valid (safety check)
                    if (!pendingTimers.has(senderId)) return;

                    // 3. Kirim Pesan
                    await message.reply('Halo! 👋\nMohon maaf, saat ini saya sedang sibuk. Pesan Anda sudah masuk dan akan saya balas nanti.\n\nTerima kasih! 🙏');
                    
                    await chat.clearState();
                    console.log(`✅ Bot membalas otomatis ke: ${senderName} (Karena Anda tidak menjawab)`);

                    // 4. Hapus dari daftar timer setelah terkirim
                    // Kita beri jeda waktu (cool down) 1 jam agar tidak spamming kalau dia balas "ok"
                    // Tapi timer ID dihapus dari map pendingTimers agar logika 'has' di atas reset,
                    // namun kita bisa tambahkan logika cooldown terpisah jika mau. 
                    // Untuk saat ini kita hapus saja agar siap menerima siklus baru.
                    pendingTimers.delete(senderId);

                }, 3000); 

            } catch (err) {
                console.log(`❌ Gagal kirim ke ${senderName}`);
            }
        }, 180000); // 3 Menit = 180000 ms

        // Simpan ID Timer ke memori agar bisa dibatalkan nanti
        pendingTimers.set(senderId, timerId);

    } catch (error) {
        console.error('Error on incoming:', error);
    }
});

// --- 2. LOGIKA DETEKSI BALASAN OWNER (Membatalkan Timer) ---
client.on('message_create', async message => {
    // 'message_create' mendeteksi SEMUA pesan (Masuk & Keluar)
    
    try {
        // Kita hanya peduli jika pesan ini dikirim oleh KITA SENDIRI (fromMe)
        if (message.fromMe) {
            // Kepada siapa kita mengirim pesan? (message.to)
            const receiverId = message.to;

            // Cek apakah orang yang kita chat ini ada dalam daftar tunggu bot?
            if (pendingTimers.has(receiverId)) {
                console.log(`🛑 ANDA MEMBALAS MANUAL ke ${receiverId}. Membatalkan bot...`);
                
                // AMBIL ID TIMER
                const timerId = pendingTimers.get(receiverId);
                
                // MATIKAN TIMER (CANCEL)
                clearTimeout(timerId);
                
                // HAPUS DARI DAFTAR
                pendingTimers.delete(receiverId);
                
                console.log('👍 Bot dibatalkan. Chat dilanjutkan manual.');
            }
        }
    } catch (error) {
        console.error('Error on message_create:', error);
    }
});

client.initialize();
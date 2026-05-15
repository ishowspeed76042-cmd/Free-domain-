import TelegramBot from 'node-telegram-bot-api';
import fs from 'fs';
import path from 'path';
import https from 'https';
import http from 'http'; // Naya: Dummy server ke liye

// --- CONFIGURATION ---
const TELEGRAM_TOKEN = '8712248611:AAHjNNE6Jspd05iSiy8ML5NivXd_-IleGxM';
const CHAT_API_KEY = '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';
const IMGBB_API_KEY = 'f4e8c093429f4a9ec2937aef8637484b';
const DOWNLOADS_PATH = '/data/data/com.termux/files/home/storage/downloads';

// --- DUMMY SERVER FOR RAILWAY ---
// Ye Railway ko batayega ki bot live hai
const PORT = process.env.PORT || 3000;
http.createServer((req, res) => {
    res.writeHead(200);
    res.end('S-PROJECTS AI is Active and Running!');
}).listen(PORT, () => {
    console.log(`[Railway]: Port ${PORT} par dummy server live hai.`);
});

const bot = new TelegramBot(TELEGRAM_TOKEN, { polling: true });
const userStates = {};

if (!fs.existsSync(DOWNLOADS_PATH)) {
    fs.mkdirSync(DOWNLOADS_PATH, { recursive: true });
}

console.log("=================================================");
console.log("🚀 S-PROJECTS AI (RAILWAY FIX) LIVE 🚀");
console.log("=================================================");

// --- ANIMATION HELPER ---
function startAnimation(chatId, action = 'typing') {
    bot.sendChatAction(chatId, action).catch(() => {});
    return setInterval(() => {
        bot.sendChatAction(chatId, action).catch(() => {});
    }, 4000);
}

// --- API: CHAT (NVIDIA) ---
function callNvidiaChatAPI(systemPrompt, userPrompt, history = [], isCoding = false) {
    return new Promise((resolve, reject) => {
        const data = JSON.stringify({
            model: "meta/llama-3.1-70b-instruct",
            messages: [{ role: "system", content: systemPrompt }, ...history, { role: "user", content: userPrompt }],
            temperature: 0.7,
            max_tokens: isCoding ? 8000 : 2048
        });

        const req = https.request({
            hostname: 'integrate.api.nvidia.com', port: 443, path: '/v1/chat/completions',
            method: 'POST',
            headers: { 'Authorization': `Bearer ${CHAT_API_KEY}`, 'Content-Type': 'application/json' }
        }, (res) => {
            let body = '';
            res.on('data', d => body += d);
            res.on('end', () => {
                if (res.statusCode !== 200) return reject(new Error("API Offline"));
                try { resolve(JSON.parse(body).choices[0].message.content); }
                catch (e) { reject(new Error("Parse error")); }
            });
        });
        req.on('error', reject);
        req.write(data);
        req.end();
    });
}

// --- API: IMGBB ---
function uploadToImgBB(imageUrl) {
    return new Promise((resolve, reject) => {
        const postData = `key=${IMGBB_API_KEY}&image=${encodeURIComponent(imageUrl)}`;
        const req = https.request({
            hostname: 'api.imgbb.com', port: 443, path: '/1/upload',
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
        }, (res) => {
            let body = '';
            res.on('data', d => body += d);
            res.on('end', () => {
                try { resolve(JSON.parse(body).data.url); }
                catch (e) { reject(new Error("Upload fail")); }
            });
        });
        req.on('error', reject);
        req.write(postData);
        req.end();
    });
}

// --- BOT MAIN LOGIC ---
bot.on('message', async (msg) => {
    const chatId = msg.chat.id;
    const text = (msg.text || "").trim();
    if (!userStates[chatId]) userStates[chatId] = { mode: 'chat', history: [] };
    const state = userStates[chatId];

    if (text === '/start') {
        state.mode = 'chat';
        return bot.sendMessage(chatId, "Bhai, wapas aa gaya! Cloud par S-PROJECTS live hai. 🚀");
    }

    if (text === '/upload') {
        state.mode = 'wait_upload';
        return bot.sendMessage(chatId, "🖼️ Photo bhejo link dene ke liye.");
    }

    if (state.mode === 'wait_upload' && msg.photo) {
        const anim = startAnimation(chatId, 'upload_photo');
        try {
            const fileId = msg.photo[msg.photo.length - 1].file_id;
            const fileLink = await bot.getFileLink(fileId);
            const link = await uploadToImgBB(fileLink);
            clearInterval(anim);
            bot.sendMessage(chatId, `🌐 Link: ${link}`);
            state.mode = 'chat';
        } catch (e) { clearInterval(anim); bot.sendMessage(chatId, "❌ Fail!"); state.mode = 'chat'; }
        return;
    }

    if (state.mode === 'chat' && text && !text.startsWith('/')) {
        const anim = startAnimation(chatId, 'typing');
        state.history.push({ role: "user", content: text });
        try {
            const reply = await callNvidiaChatAPI("Hinglish natural assistant. Concisely.", text, state.history, false);
            state.history.push({ role: "assistant", content: reply });
            clearInterval(anim);
            bot.sendMessage(chatId, reply);
        } catch (e) { clearInterval(anim); bot.sendMessage(chatId, "❌ Error!"); }
    }
});
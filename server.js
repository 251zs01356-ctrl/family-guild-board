const express = require('express');
const app = express();
const http = require('http');
const server = http.createServer(app);
const { Server } = require("socket.io");
const io = new Server(server);
const cron = require('node-cron');

// 💾 追加：データベース用のパッケージを読み込む
const sqlite3 = require('sqlite3');
const { open } = require('sqlite');

app.use(express.static('public'));

// データベースの準備とサーバー起動をまとめた関数
async function setupServer() {
    // 1. データベースファイル（セーブデータ）を開く。無ければ自動で作られます。
    const db = await open({
        filename: './guild.db',
        driver: sqlite3.Database
    });

    // 2. データを保存する「クエスト表（テーブル）」を作成する
    await db.exec(`
        CREATE TABLE IF NOT EXISTS quests (
            taskId TEXT PRIMARY KEY,
            isChecked INTEGER
        )
    `);

    // 3. 初めて起動した時だけ、初期データ（すべて未クリア）を書き込む
    const count = await db.get('SELECT COUNT(*) as count FROM quests');
    if (count.count === 0) {
        await db.run('INSERT INTO quests (taskId, isChecked) VALUES ("task1", 0), ("task2", 0), ("task3", 0)');
    }

    // データベースから現在の状態を読み取って、配りやすい形にまとめる便利関数
    async function getQuestState() {
        const rows = await db.all('SELECT * FROM quests');
        let state = {};
        rows.forEach(row => {
            state[row.taskId] = row.isChecked === 1; // 1ならtrue、0ならfalseに変換
        });
        return state;
    }

    // 毎日0時0分のリセット処理
    cron.schedule('0 0 * * *', async () => {
        console.log('🕒 0時になりました。データベースをリセットします！');
        
        // データベースのチェック状態をすべて「0（未クリア）」に書き換える
        await db.run('UPDATE quests SET isChecked = 0');
        
        // リセット後の状態を読み込み直して全員に送信
        const state = await getQuestState();
        io.emit('init_state', state);
    }, { timezone: "Asia/Tokyo" });

    // 通信の処理
    io.on('connection', async (socket) => {
        console.log('冒険者がギルドボードにアクセスしました！');

        // アクセスしてきた人に、現在のデータベースの状態を送る
        const state = await getQuestState();
        socket.emit('init_state', state);

        socket.on('quest_toggle', async (data) => {
            console.log('状態の変更を受信:', data);
            
            // 受け取ったデータを元に、データベースを上書き保存する
            await db.run('UPDATE quests SET isChecked = ? WHERE taskId = ?', [data.checked ? 1 : 0, data.taskId]);
            
            // 他の全員にリアルタイム送信
            socket.broadcast.emit('quest_sync', data);
        });

        socket.on('disconnect', () => {
            console.log('冒険者が退出しました');
        });
    });

    // 準備が全て整ってからサーバーを起動する
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`ギルドボードのサーバーが起動しました。ポート: ${PORT}`);
});
}

// 上で作った関数を実行！
setupServer();
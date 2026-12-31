"use strict";
const fs = require('fs');
const Puncher = require('./puncher')
// const manualRecognizer = require('./recognizer/manualRecognizer');
const MLRecognizer = require('./recognizer/MLRecognizer');

const WORKSPACE = process.env.DATA_PATH || './workspace';

const fmt = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    dateStyle: 'short'
});

async function runPuncher(isForced = false) {

    console.log(`START\n${new Date()}`);
    try {
        const data = JSON.parse(fs.readFileSync(`${WORKSPACE}/users.json`, 'utf-8'))['users'];
        const sdate = fmt.format(new Date());
        fs.mkdirSync(`${WORKSPACE}/log`, { recursive: true });
        for (const user of data) {
            const username = user['username'];
            const password = user['password'];
            const filePath = `${WORKSPACE}/log/${username}.json`;
            let log = {};
            console.log(`USER @${username}: RUN`);
            try {
                log = JSON.parse(fs.readFileSync(filePath, 'utf-8')).logs ?? {};
            } catch {
                log = {};
            }
            if (sdate in log && !isForced) {
                console.log(`USER @${username}: ALREADY`);
                continue;
            }
            let puncher = new Puncher(username, password, MLRecognizer);
            try {
                let res = await puncher.run();
                log[sdate] = res['result'];
                console.log(`USER @${username}: ${res['method']} SUCCESS`);
                fs.writeFileSync(filePath, JSON.stringify({ logs: log }, null, 2), { encoding: 'utf-8', flag: 'w' });
            } catch (err) {
                console.log(`USER @${username}: ${err.message}`);
            }
            puncher = null;
        }
        console.log(`FINISH\n`);
    } catch (err) {
        console.log(`FAIL: ${err.message}`);
    }
}

(async () => await runPuncher())();

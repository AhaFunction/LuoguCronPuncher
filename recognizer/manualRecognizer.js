"use strict";
const fs = require('fs');
const readline = require('readline');

async function manualRecognizer(imageBuffer) {
    const filePath = './captcha.jpg';
    fs.writeFileSync(filePath, imageBuffer);
    console.log(`Saved in: ${filePath}`);
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
    });
    return new Promise(resolve => {
        rl.question('Input: ', answer => {
            rl.close();
            resolve(answer.trim());
        });
    });
}

module.exports = manualRecognizer;
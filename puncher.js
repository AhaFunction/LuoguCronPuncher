"use strict";
const axios = require('axios');
const cheerio = require('cheerio');

function sleep(delay) {
    return new Promise(_r => setTimeout(_r, delay));
}

class Puncher {
    static baseURL = 'https://www.luogu.com.cn';
    static auth = ['_uid', 'C3VK', '__client_id'];
    constructor(userName, password, recognizer, maxRetries = 3, delay = 250) {
        if (typeof recognizer !== 'function') throw new Error(`recognizer MUST A FUNCTION!`);
        this.Cookies = {}
        this.userName = userName;
        this.password = password;
        this.recognizer = recognizer;
        this.maxRetries = maxRetries;
        this.delay = delay;
        this.api = axios.create({
            baseURL: Puncher.baseURL,
            timeout: 10000,
            maxRedirects: 0,
            validateStatus: (status) => (status >= 200 && status < 400 && status !== 429),
        });
        this.api.interceptors.request.use((config) => {
            let newCookie = '';
            for (const key of Puncher.auth)
                if (key in this.Cookies)
                    newCookie += key + '=' + this.Cookies[key] + ';';
            if (newCookie.length) config.headers.Cookie = newCookie;
            return config;
        });
        this.api.interceptors.response.use((res) => {
            const setCookies = this.parseCookies(res.headers.getSetCookie());
            for (const key of Puncher.auth)
                if (key in setCookies)
                    this.Cookies[key] = setCookies[key];
            if (res.status >= 300 && res.status < 400) {
                const depth = res.config._rDepth || 0;
                if (depth >= 3) throw new Error(`TOO MANY REDIRCTION!`)
                return this.api({
                    ...res.config,
                    _rDepth: depth + 1
                });
            }
            return res;
        });
    }
    parseCookies(pCookies) {
        const res = {};
        for (const Cookie of pCookies) {
            const parts = Cookie.split(';');
            for (const part of parts) {
                const idx = part.indexOf('=');
                const key = part.slice(0, idx).trim();
                const value = part.slice(idx + 1).trim();
                res[key] = value;
            }
        }
        return res;
    }

    async getToken() {
        try {
            await this.api.get('/');
        } catch (err) {
            throw new Error(`FAIL IN getToken: ${err.message}`);
        }
    }
    async getCaptcha() {
        try {
            const res = await this.api.get('/lg4/captcha', {
                responseType: 'arraybuffer',
                params: {
                    _t: Date.now() + Math.random()
                }
            });
            this.captcha = await this.recognizer(res.data);
        } catch (err) {
            throw new Error(`FAIL IN getCaptcha: ${err.message}`);
        }
    }
    async login() {
        try {
            await this.api.post('/do-auth/password', {
                username: this.userName,
                password: this.password,
                captcha: this.captcha
            });
        } catch (err) {
            throw new Error(`FAIL IN login: ${err.message}`);
        }
    }
    async punch() {
        try {
            const res = await this.api.get('/index/ajax_punch');
            return res.data;
        } catch (err) {
            throw new Error(`FAIL IN punch: ${err.message}`);
        }
    }
    async getResult() {
        try {
            const res = await this.api.get('/');
            const content = cheerio.load(res.data)('div.am-u-md-4.lg-punch.am-text-center').html();
            return content;
        } catch (err) {
            throw new Error(`FAIL IN getResult: ${err.message}`);
        }
    }
    async retry(fn) {
        let delay = this.delay;
        for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
            try {
                return await fn();
            } catch (err) {
                console.log(`USER @${this.userName}: TRYING TIMES = ${attempt} , ${err.message}`);
                if (attempt == this.maxRetries) {
                    throw err;
                }
                await sleep(delay);
                delay *= 2;
            }
        }
    }
    async run() {
        try {
            await sleep(this.delay);
            await this.retry(async () => await this.getToken());
            await sleep(this.delay);
            await this.retry(async () => {
                await this.getCaptcha();
                await sleep(this.delay);
                await this.login();
            });
            await sleep(this.delay);
            let res = (await this.retry(async () => await this.punch()));
            let mth = '';
            if (res['code'] == 200) {
                res = res['more']['html'];
                mth = 'punch';
            } else if (res['code'] == 201) {
                await sleep(this.delay);
                res = await this.retry(async () => await this.getResult());
                mth = 'getResult';
            }
            res = '<div class="am-u-md-4 lg-punch am-text-center">' + res + '</div>';
            return {
                'result': res,
                'method': mth
            };
        } catch (err) {
            throw err;
        }
    }
}

module.exports = Puncher;
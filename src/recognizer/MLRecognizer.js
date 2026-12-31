"use strict";
const jpeg = require('jpeg-js')
const model = require('./model/model.json');

class Tensor {
    constructor(n, c, h, w, data) {
        this.n = n;
        this.c = c;
        this.h = h;
        this.w = w;
        if (data === undefined) this.data = new Float32Array(n * c * h * w);
        else this.data = data;
    }
    static fromFile(name) {
        const [n, c, h, w] = model[name]["shape"];
        return new Tensor(n, c, h, w, model[name]["data"]);
    }


    get(n, c, h, w) {
        if (n < 0 || n >= this.n || c < 0 || c >= this.c || h < 0 || h >= this.h || w < 0 || w >= this.w) return 0;
        return this.data[((n * this.c + c) * this.h + h) * this.w + w];
    }
    set(n, c, h, w, val) {
        this.data[((n * this.c + c) * this.h + h) * this.w + w] = val;
    }
    relu() {
        for (let i = 0; i < this.data.length; i++) {
            if (this.data[i] < 0) this.data[i] = 0;
        }
    }
    add(input2) {
        for (let i = 0; i < this.data.length; i++) {
            this.data[i] += input2.data[i];
        }
    }
}

const w1 = Tensor.fromFile("features.0.conv1.weight");
const b1 = Tensor.fromFile("features.0.conv1.bias");
const w2 = Tensor.fromFile("features.0.conv2.weight");
const b2 = Tensor.fromFile("features.0.conv2.bias");
const w3 = Tensor.fromFile("features.0.shortcut.0.weight");
const b3 = Tensor.fromFile("features.0.shortcut.0.bias");

const w4 = Tensor.fromFile("features.2.conv1.weight");
const b4 = Tensor.fromFile("features.2.conv1.bias");
const w5 = Tensor.fromFile("features.2.conv2.weight");
const b5 = Tensor.fromFile("features.2.conv2.bias");
const w6 = Tensor.fromFile("features.2.shortcut.0.weight");
const b6 = Tensor.fromFile("features.2.shortcut.0.bias");

const w7 = Tensor.fromFile("features.4.conv1.weight");
const b7 = Tensor.fromFile("features.4.conv1.bias");
const w8 = Tensor.fromFile("features.4.conv2.weight");
const b8 = Tensor.fromFile("features.4.conv2.bias");
const w9 = Tensor.fromFile("features.4.shortcut.0.weight");
const b9 = Tensor.fromFile("features.4.shortcut.0.bias");

const w10 = Tensor.fromFile("features.6.conv1.weight");
const b10 = Tensor.fromFile("features.6.conv1.bias");
const w11 = Tensor.fromFile("features.6.conv2.weight");
const b11 = Tensor.fromFile("features.6.conv2.bias");

const w12 = Tensor.fromFile("onnx::MatMul_64");
const b12 = Tensor.fromFile("head.bias");
const CHARS = '123456789abcdefghijklmnopqrstuvwxyz'


function conv(input, weight, bias, relu = false) {

    const ci = input.c, hi = input.h, wi = input.w;
    const co = weight.n, ho = input.h, wo = input.w;
    const bd = ((weight.h / 2) | 0);
    const res = new Tensor(1, co, ho, wo);

    for (let i = 0; i < co; i++) {
        for (let k = 0; k < hi; k++) {
            for (let l = 0; l < wi; l++) {
                let sum = 0.0;
                for (let j = 0; j < ci; j++) {
                    for (let x = -bd; x <= bd; x++) {
                        for (let y = -bd; y <= bd; y++) {
                            sum += input.get(0, j, k + x, l + y) * weight.get(i, j, x + bd, y + bd);
                        }
                    }
                }
                res.set(0, i, k, l, sum + bias.get(0, 0, 0, i));
            }
        }
    }
    if (relu) res.relu();
    return res;
}

function maxPool(input, kernalSiz) {
    const ci = input.c, hi = input.h, wi = input.w;
    const co = ci, ho = ((hi / kernalSiz) | 0), wo = ((wi / kernalSiz) | 0);
    const res = new Tensor(1, co, ho, wo);
    for (let i = 0; i < co; i++) {
        for (let j = 0; j < ho; j++) {
            for (let k = 0; k < wo; k++) {
                let maxV = -1e9;
                for (let x = 0; x < kernalSiz; x++) {
                    for (let y = 0; y < kernalSiz; y++) {
                        maxV = Math.max(input.get(0, i, j * kernalSiz + x, k * kernalSiz + y), maxV);
                    }
                }
                res.set(0, i, j, k, maxV);
            }
        }
    }
    return res;
}

function resBlock(input, weight1, bias1, weight2, bias2, shortcut = false, weight3, bias3) {
    const res = conv(conv(input, weight1, bias1, true), weight2, bias2);
    if (shortcut) res.add(conv(input, weight3, bias3));
    else res.add(input);
    res.relu();
    return res;
}

function averagePool(input, kernalSizX, kernalSizY) {
    const ci = input.c, hi = input.h, wi = input.w;
    const co = ci, ho = ((hi / kernalSizX) | 0), wo = ((wi / kernalSizY) | 0);
    const res = new Tensor(1, co, ho, wo);
    for (let i = 0; i < co; i++) {
        for (let j = 0; j < ho; j++) {
            for (let k = 0; k < wo; k++) {
                let sum = 0.0;
                for (let x = 0; x < kernalSizX; x++) {
                    for (let y = 0; y < kernalSizY; y++) {
                        sum += input.get(0, i, j * kernalSizX + x, k * kernalSizY + y);
                    }
                }
                res.set(0, i, j, k, sum / (kernalSizX * kernalSizY));
            }
        }
    }
    return res;
}

function linear(input, weight, bias) {
    const res = new Float32Array(4 * 35);
    for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 35; j++) {
            for (let k = 0; k < 128; k++) {
                res[i * 35 + j] += weight.get(0, 0, k, j) * input.get(0, k, 0, i);
            }
            res[i * 35 + j] += bias.get(0, 0, 0, j);
        }
    }
    return res;
}

function forward(input) {
    let res;
    res = maxPool(resBlock(input, w1, b1, w2, b2, true, w3, b3), 2);
    res = maxPool(resBlock(res, w4, b4, w5, b5, true, w6, b6), 2);
    res = maxPool(resBlock(res, w7, b7, w8, b8, true, w9, b9), 2);
    res = averagePool(resBlock(res, w10, b10, w11, b11), 4, 3); // 1 * 128 * 1 * 4
    res = linear(res, w12, b12);
    return res;
}

function predict(input) {
    const raw = forward(input);
    let res = '';
    for (let i = 0; i < 4; i++) {
        let maxV = -1e9, idx;
        for (let j = 0; j < 35; j++) {
            if (raw[i * 35 + j] > maxV) {
                maxV = raw[i * 35 + j];
                idx = j;
            }
        }
        res = res + CHARS[idx];
    }
    return res;
}

async function MLRecognizer(imageBuffer) {
    const imageData = jpeg.decode(imageBuffer);
    const img = new Tensor(1, 3, 35, 96);
    for (let i = 0; i < imageData.data.length; i += 4) {
        const y = (i / 4) % 90, x = ((i / 4) / 90) | 0;
        img.set(0, 0, x, y + 3, imageData.data[i] / 255.0);
        img.set(0, 1, x, y + 3, imageData.data[i + 1] / 255.0);
        img.set(0, 2, x, y + 3, imageData.data[i + 2] / 255.0);
    }
    const res = predict(img);
    return res;
}

module.exports = MLRecognizer;
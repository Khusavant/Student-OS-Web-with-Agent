// Polyfill DOMMatrix to prevent pdf.js from crashing in Node environments
if (typeof global !== 'undefined' && typeof global.DOMMatrix === 'undefined') {
    global.DOMMatrix = class DOMMatrix { constructor() {} } as any;
}

const pdfParseModule = require('pdf-parse');
const pdfParse = pdfParseModule.default || pdfParseModule;

export default pdfParse;

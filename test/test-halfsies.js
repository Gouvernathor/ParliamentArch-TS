import { JSDOM } from 'jsdom';
globalThis.document = new JSDOM().window.document;

import * as parliamentarch from '@parliamentarch/svg';
import * as fs from 'fs';

const attribution = new Map([
    [{color: "#DD0000"}, 17],
    [{color: "#cc2443"}, 71],
    [{color: "#00c000"}, 38],
    [{color: "#ff8080"}, 68],
    [{color: "#e1a5e1"}, 23],
    [{color: "#ff9900"}, 37],
    [{color: "#ffeb00"}, 90],
    [{color: "#0001b8"}, 36],
    [{color: "#0066cc"}, 48],
    [{color: "#162561"}, 17],
    [{color: "#0d378a"}, 54],
    [{color: "#dddddd"}, 10],
    [{color: "#ffffff"}, 0],
]);

fs.writeFileSync("./sample-maj.svg", parliamentarch.getSVGFromAttribution(attribution, {
    majorityLines: [
        {color: "rebeccapurple"},
    ],
}).outerHTML);

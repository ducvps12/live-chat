import fs from 'node:fs';

const code = fs.readFileSync('public/widget/loader.js', 'utf8');
const lines = code.split('\n');

let balance = 0;
let stack = [];

for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (let j = 0; j < line.length; j++) {
        const char = line[j];
        if (char === '{') {
            balance++;
            stack.push({ line: i + 1, col: j + 1 });
        } else if (char === '}') {
            balance--;
            if (stack.length > 0) stack.pop();
            else console.log(`Extra closing brace at line ${i + 1}:${j + 1}`);
        }
    }
}

console.log(`Final brace balance: ${balance}`);
if (stack.length > 0) {
    console.log('Unclosed braces at lines:', stack.slice(-5));
}

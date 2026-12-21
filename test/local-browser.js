import {execFileSync} from 'node:child_process'
import {existsSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

const dir=fileURLToPath(new URL('.',import.meta.url))
const suites=readdirSync(dir).filter(name=>/^local-.*\.browser\.js$/.test(name)).sort()
if(!suites.length)throw Error('単一ファイル版のテストがありません')
if(!existsSync('out/furigana.html'))throw Error('out/furigana.html がありません。先に npm run build を実行してください')
// 辞書とブラウザーを同時に何組も起動しないよう、順番に実行する。
for(const suite of suites){
 console.log(suite)
 execFileSync(process.execPath,[join(dir,suite)],{stdio:'inherit'})
}

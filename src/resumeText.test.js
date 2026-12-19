import assert from 'node:assert/strict'
import test from 'node:test'
import { strToU8, zipSync } from 'fflate'
import {
  decodeTextBytes,
  extractDocxText,
  extractOdtText,
  extractRtfText,
  extractTextFromResumeBytes,
} from './resumeText.ts'

test('decodes UTF-8, UTF-16 and Windows-1252 text', () => {
  assert.equal(decodeTextBytes(strToU8('Currículo')), 'Currículo')
  assert.equal(
    decodeTextBytes(new Uint8Array([0x43, 0x75, 0x72, 0x72, 0xed, 0x63])),
    'Curríc',
  )
  assert.equal(
    decodeTextBytes(new Uint8Array([0xff, 0xfe, 0x52, 0x00, 0x65, 0x00])),
    'Re',
  )
})

test('extracts plain text resumes', () => {
  const text = extractTextFromResumeBytes(
    strToU8('  Desenvolvedora React e Node.js  '),
    'txt',
  )
  assert.equal(text, 'Desenvolvedora React e Node.js')
})

test('extracts DOCX paragraphs, tabs, breaks and entities', () => {
  const xml =
    '<w:document><w:body>' +
    '<w:p><w:r><w:t>React &amp; Node.js</w:t></w:r><w:r><w:tab/></w:r>' +
    '<w:r><w:t>MySQL</w:t></w:r></w:p>' +
    '<w:p><w:r><w:t>APIs REST</w:t></w:r><w:r><w:br/></w:r>' +
    '<w:r><w:t>JWT</w:t></w:r></w:p>' +
    '<w:del><w:r><w:delText>Java</w:delText></w:r></w:del>' +
    '</w:body></w:document>'

  assert.equal(extractDocxText(xml), 'React & Node.js\tMySQL\nAPIs REST\nJWT')

  const docx = zipSync({ 'word/document.xml': strToU8(xml) })
  assert.match(extractTextFromResumeBytes(docx, 'docx'), /React & Node\.js/)
})

test('extracts ODT paragraphs and inline text', () => {
  const xml =
    '<office:document-content><office:body><office:text>' +
    '<text:h>Desenvolvedora Full Stack</text:h>' +
    '<text:p>React<text:s/>e <text:span>Node.js</text:span>' +
    '<text:line-break/>MySQL</text:p>' +
    '</office:text></office:body></office:document-content>'

  assert.equal(
    extractOdtText(xml),
    'Desenvolvedora Full Stack\nReact e Node.js\nMySQL',
  )

  const odt = zipSync({ 'content.xml': strToU8(xml) })
  assert.match(extractTextFromResumeBytes(odt, 'odt'), /Full Stack/)
})

test('extracts visible RTF text and skips formatting destinations', () => {
  const rtf =
    String.raw`{\rtf1\ansi\ansicpg1252{\fonttbl{\f0 Arial;}}{\colortbl;\red0\green0\blue0;}` +
    String.raw`\f0\fs24 Curr\'edculo: React, Node.js e MySQL.\par ` +
    String.raw`Experi\u234?ncia com APIs REST e JWT.\par}`

  assert.equal(
    extractRtfText(rtf),
    'Currículo: React, Node.js e MySQL.\nExperiência com APIs REST e JWT.',
  )
  assert.equal(extractTextFromResumeBytes(strToU8(rtf), 'rtf'), extractRtfText(rtf))
})

test('reports invalid DOCX and ODT archives clearly', () => {
  assert.throws(
    () => extractTextFromResumeBytes(strToU8('não é zip'), 'docx'),
    /Não foi possível ler este DOCX/,
  )
  assert.throws(
    () =>
      extractTextFromResumeBytes(
        zipSync({ 'outro.xml': strToU8('<x/>') }),
        'odt',
      ),
    /não parece ser um ODT válido/,
  )
})

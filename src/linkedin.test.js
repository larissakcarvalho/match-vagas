import assert from 'node:assert/strict'
import test from 'node:test'
import { strToU8, zipSync } from 'fflate'
import {
  extractLinkedInZip,
  normalizeLinkedInUrl,
  parseCsv,
  parseLinkedInCsvFiles,
  parseLinkedInImportFiles,
  suggestFromLinkedInImport,
} from './linkedin.js'

test('normalizes only LinkedIn profile URLs', () => {
  assert.equal(
    normalizeLinkedInUrl('linkedin.com/in/larissa-carvalho/'),
    'https://www.linkedin.com/in/larissa-carvalho',
  )
  assert.equal(
    normalizeLinkedInUrl('https://www.linkedin.com/in/larissa-carvalho?trk=public'),
    'https://www.linkedin.com/in/larissa-carvalho',
  )
  assert.equal(normalizeLinkedInUrl('https://example.com/in/larissa'), '')
  assert.equal(normalizeLinkedInUrl('https://www.linkedin.com/company/acme'), '')
  assert.equal(normalizeLinkedInUrl(''), '')
})

test('parses CSV with quotes, commas, newlines and CRLF', () => {
  const rows = parseCsv(
    '\uFEFFName,Description\r\n"React, Node.js","Primeira linha\nSegunda ""linha"""\r\nMySQL,Simples\r\n',
  )

  assert.deepEqual(rows, [
    ['Name', 'Description'],
    ['React, Node.js', 'Primeira linha\nSegunda "linha"'],
    ['MySQL', 'Simples'],
  ])
})

test('parses semicolon CSV exports', () => {
  assert.deepEqual(parseCsv('Nome;Descrição\nReact;Frontend\n'), [
    ['Nome', 'Descrição'],
    ['React', 'Frontend'],
  ])
})

test('reads Skills.csv and Positions.csv from a LinkedIn export', () => {
  const imported = parseLinkedInCsvFiles([
    {
      name: 'Skills.csv',
      text: 'Name\nReact.js\nNode\nMySQL\nComunicação\nReact\n',
    },
    {
      name: 'Positions.csv',
      text:
        'Company Name,Title,Description\n' +
        '"Empresa, Exemplo","Desenvolvedora Full Stack","APIs REST com Node.js"\n' +
        'Outra,Desenvolvedora Frontend,React\n',
    },
    { name: 'Connections.csv', text: 'First Name,Last Name\nAna,Silva\n' },
  ])

  assert.deepEqual(imported.skills, ['React.js', 'Node', 'MySQL', 'Comunicação'])
  assert.deepEqual(imported.roles, [
    'Desenvolvedora Full Stack',
    'Desenvolvedora Frontend',
  ])
  assert.match(imported.positionText, /APIs REST/)
  assert.deepEqual(imported.foundFiles, ['Skills.csv', 'Positions.csv'])
})

test('reads Skills and Positions from the export ZIP', () => {
  const zip = zipSync({
    'Skills.csv': strToU8('Name\nReact\nTypeScript\n'),
    'Positions.csv': strToU8(
      'Company Name,Title,Description\nAcme,Frontend Developer,React\n',
    ),
    'media/foto.jpg': new Uint8Array([1, 2, 3]),
  })

  const imported = extractLinkedInZip(zip)
  assert.deepEqual(imported.skills, ['React', 'TypeScript'])
  assert.deepEqual(imported.roles, ['Frontend Developer'])
})

test('suggests new canonical and custom skills plus desired roles', () => {
  const suggestions = suggestFromLinkedInImport(
    {
      skills: ['React.js', 'Node', 'Comunicação', 'MySQL'],
      roles: ['Desenvolvedora Full Stack', 'Frontend'],
    },
    { skills: ['react'], desiredRoles: ['Frontend'] },
  )

  assert.deepEqual(suggestions, {
    skills: ['nodejs', 'Comunicação', 'mysql'],
    roles: ['Desenvolvedora Full Stack'],
  })
})

test('imports ZIP and loose CSV files locally', async () => {
  const zip = zipSync({
    'Skills.csv': strToU8('Name\nReact\n'),
  })
  const files = [
    {
      name: 'linkedin-export.zip',
      size: zip.length,
      arrayBuffer: async () => zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength),
    },
    {
      name: 'Positions.csv',
      size: 80,
      arrayBuffer: async () =>
        strToU8('Company Name,Title\nAcme,Desenvolvedora Full Stack\n').buffer,
    },
  ]

  const imported = await parseLinkedInImportFiles(files)
  assert.deepEqual(imported.skills, ['React'])
  assert.deepEqual(imported.roles, ['Desenvolvedora Full Stack'])
})

test('rejects imports without LinkedIn skills or positions', async () => {
  await assert.rejects(
    () =>
      parseLinkedInImportFiles([
        {
          name: 'Connections.csv',
          size: 30,
          arrayBuffer: async () => strToU8('First Name\nAna\n').buffer,
        },
      ]),
    /Não encontrei habilidades nem cargos/,
  )
  await assert.rejects(
    () =>
      parseLinkedInImportFiles([
        { name: 'perfil.pdf', size: 10, arrayBuffer: async () => new ArrayBuffer(10) },
      ]),
    /não é ZIP nem CSV/,
  )
})

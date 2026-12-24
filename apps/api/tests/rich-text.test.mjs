import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { plainTextOf, sanitizeRichText } from '../server/utils/richText.ts'

describe('rich text of contract violations', () => {
  test('keeps formatting, drops attributes and other tags', () => {
    assert.equal(
      sanitizeRichText('<div><p style="x" onclick="y">一 <strong>二</strong></p><ul><li>三<li>四</ul></div>'),
      '<p>一 <strong>二</strong></p><ul><li>三</li><li>四</li></ul>',
    )
    assert.equal(sanitizeRichText('<P>大<BR/>小</P>'), '<p>大<br>小</p>')
  })

  test('drops scripts and the like with their content', () => {
    assert.equal(sanitizeRichText('<p>一</p><script>alert(1)</script><style>p{}</style><p>二</p>'), '<p>一</p><p>二</p>')
    assert.equal(sanitizeRichText('<p>一</p><svg><script>alert(1)</script></svg>'), '<p>一</p>')
    assert.equal(sanitizeRichText('<script>alert(1)'), null)
  })

  test('wraps plain text, keeping line breaks and special characters', () => {
    assert.equal(sanitizeRichText('一\r\n二 & 三'), '<p>一<br>二 &amp; 三</p>')
    assert.equal(sanitizeRichText('5 < 6 > 4'), '<p>5 &lt; 6 &gt; 4</p>')
  })

  test('is null without any text', () => {
    for (const empty of ['', '  ', '<p></p>', '<p>&nbsp;<br></p>', null, undefined, 5, {}]) {
      assert.equal(sanitizeRichText(empty), null)
    }
  })

  test('nothing but the allowed tags survives, and every tag is closed', () => {
    const parts = [
      '<', '>', '/', '!', '--', '<!--', '-->', '"', "'", '=', ' ', 'a', '&', '&lt;', '&#60;', '<p', '<p>', '</p>', '<br>', '<strong>', '</strong>',
      '<ul>', '<li>', '</ul>', '<script', '<script>', '</script>', '<img src=x onerror=alert(1)>', '<svg/onload=alert(1)>', '<a href="javascript:x">',
      '<p title="<img src=x onerror=1>">', '<scr<script>ipt>', '\0', '\n', '<?', '<![CDATA[',
    ]
    let seed = 1
    const random = (max) => (seed = (seed * 48271) % 2147483647) % max
    for (let round = 0; round < 20000; round++) {
      const input = Array.from({ length: 1 + random(10) }, () => parts[random(parts.length)]).join('')
      const output = sanitizeRichText(input) ?? ''
      const open = []
      const rest = output.replace(/<(\/?)(p|br|strong|u|ul|ol|li)>/g, (_, slash, tag) => {
        if (slash) assert.equal(open.pop(), tag, input)
        else if (tag !== 'br') open.push(tag)
        return ''
      })
      assert.ok(!/[<>]/.test(rest), `${input} -> ${output}`)
      assert.deepEqual(open, [], input)
    }
  })

  test('plainTextOf() gives the text back', () => {
    assert.equal(plainTextOf('<p>一 &amp; <strong>二</strong></p><ul><li>三</li></ul>'), '一 & 二\n三')
    assert.equal(plainTextOf('&#60;b&#x3E; &unknown;'), '<b> &unknown;')
  })
})

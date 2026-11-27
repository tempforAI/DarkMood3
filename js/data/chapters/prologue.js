DM.registerChapter({ id: 'prologue', title: '序章', name: '测试', next: null, start: 'p_start',
  evidence: { p_a: { name: '测试', icon: 'cake', desc: 'x' } },
  explore: {},
  games: {
    p_g1: { type: 'frames', src: 'TEST', prompt: '哪一帧？', frames: [ { tc: '22:00:00', bg: 'black', text: 'A' }, { tc: '22:01:00', dark: true, noise: true, text: 'B' }, { tc: '22:02:00', text: 'C' } ], answer: 2, hint: 'C' },
    p_g2: { type: 'sequence', prompt: '排序', items: [ { t: '21:00', text: '一' }, { t: '21:05', text: '二' }, { t: '22:00', text: '三' }, { t: '22:40', text: '四' } ], hint: 'h' }
  },
  script: String.raw`
# p_start
@bg black
@forum on 【実況】テスト
@post 名無しの乗客 ID:aaa|测试一帖ｗ
@post 名無しの夜枭 ID:bbb|各位／旅客。
ritsu: 测试。
@se owl
owl: 各位／旅客。
@game p_g1
@game p_g2
@get p_a
@forum off
ritsu: 完。
@end
` });

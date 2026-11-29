import { describe, expect, it } from 'vitest';
import { parseExpression } from './expression';

const names = ['기본', '웃음', '화남 크게'];

describe('대사 끝 #표정', () => {
  it('끝의 #표정명을 떼고 표정으로 쓴다', () => {
    expect(parseExpression('그래 #웃음', names)).toEqual({ text: '그래', expression: '웃음' });
    expect(parseExpression('그래#웃음  ', names)).toEqual({ text: '그래', expression: '웃음' });
  });
  it('띄어쓰기 있는 표정 이름도 된다', () => {
    expect(parseExpression('뭐라고? #화남 크게', names)).toEqual({ text: '뭐라고?', expression: '화남 크게' });
  });
  it('없는 표정이거나 중간에 있으면 대사 그대로', () => {
    expect(parseExpression('3번 #출구', names)).toEqual({ text: '3번 #출구' });
    expect(parseExpression('#웃음 하고 말했다', names)).toEqual({ text: '#웃음 하고 말했다' });
  });
  it('표정만 적으면 대사는 비어 있다', () => {
    expect(parseExpression('#기본', names)).toEqual({ text: '', expression: '기본' });
  });
});

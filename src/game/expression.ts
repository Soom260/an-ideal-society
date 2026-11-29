/** 대사 끝에 붙이는 표정 지정 기호. 예: "그래 #웃음" */
export const EXPRESSION_MARK = '#';

/**
 * 대사 끝의 "#표정명"을 떼어 낸다.
 * 내 표정 목록에 있는 이름일 때만 표정으로 보고, 아니면 대사 그대로 둔다.
 * 표정 이름에 띄어쓰기가 있어도 되도록 가장 긴 이름부터 맞춰 본다.
 */
export function parseExpression(text: string, names: string[]): { text: string; expression?: string } {
  const trimmed = text.trimEnd();
  const sorted = [...names].sort((a, b) => b.length - a.length);
  for (const name of sorted) {
    const tag = EXPRESSION_MARK + name;
    if (trimmed.endsWith(tag)) {
      return { text: trimmed.slice(0, -tag.length).trimEnd(), expression: name };
    }
  }
  return { text };
}

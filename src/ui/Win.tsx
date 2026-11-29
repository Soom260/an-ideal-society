import type { ReactNode } from 'react';

/** 화면 시안의 창 모양 틀: 제목 줄 + 장식 버튼 */
export function Win({
  title,
  className = '',
  extra,
  children,
}: {
  title: ReactNode;
  className?: string;
  extra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className={`win ${className}`}>
      <header className="win-title">
        <span className="win-name">{title}</span>
        {extra}
        <span className="win-btns" aria-hidden>
          <i>_</i>
          <i>□</i>
          <i>×</i>
        </span>
      </header>
      <div className="win-body">{children}</div>
    </section>
  );
}

import { useEffect, useState } from "react";

export function TypingText({ text, speed = 50, className = "" }) {
  const [displayedText, setDisplayedText] = useState("");

  useEffect(() => {
    let index = 0;
    const interval = setInterval(() => {
      setDisplayedText(text.slice(0, index));
      index++;
      if (index > text.length) clearInterval(interval);
    }, speed);
    return () => clearInterval(interval);
  }, [text, speed]);

  return <span className={className}>{displayedText}</span>;
}

export function PulseBadge({ children, className = "" }) {
  return (
    <span className={`relative inline-flex ${className}`}>
      {children}
      <span className="absolute top-0 right-0 -mr-1 -mt-1 flex h-2 w-2">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
        <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500"></span>
      </span>
    </span>
  );
}

export function FadeIn({ children, delay = 0, className = "" }) {
  return (
    <div 
      className={`animate-in fade-in slide-in-from-bottom-4 duration-1000 opacity-0 ${className}`}
      style={{ 
        animationDelay: `${delay}ms`,
        animationFillMode: 'forwards'
      }}
    >
      {children}
    </div>
  );
}

import React from 'react';

export const AntaresLogo: React.FC = () => {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <svg
        width="44"
        height="44"
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="48" height="48" rx="8" fill="#007875" />
        <path
          d="M24 9L11.5 38H17.8L20.3 31.6H27.7L30.2 38H36.5L24 9ZM21.9 26.8L24 20.9L26.1 26.8H21.9Z"
          fill="#FFFFFF"
        />
        <circle cx="24" cy="14" r="1.8" fill="#00E175" />
      </svg>
      <div className="leading-tight">
        <div className="font-bold text-[13px] tracking-tight text-salta-700 uppercase">
          COLÉGIO ANTARES
        </div>
      </div>
    </div>
  );
};

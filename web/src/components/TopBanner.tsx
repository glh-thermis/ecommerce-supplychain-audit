import React from 'react';

export const TopBanner: React.FC = () => {
  return (
    <header className="top-banner" role="banner">
      <div className="top-banner-brand">
        <svg
          className="shield-check-svg"
          width="28"
          height="28"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M12 2L4 5.5V11.5C4 16.8 7.4 21.6 12 23C16.6 21.6 20 16.8 20 11.5V5.5L12 2Z"
            fill="#16A34A"
          />
          <path
            d="M8.5 12.2L10.8 14.5L15.8 9.5"
            stroke="#FFFFFF"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className="top-banner-title">
          电商单品供应链与成本穿透审计工作台
        </span>
      </div>
    </header>
  );
};

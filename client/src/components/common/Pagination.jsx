// ==============================================================================
// Pagination Component — QMS
// Client-side pagination with Midnight Teal styling (Light & Dark Mode)
// ==============================================================================

import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import './Pagination.css';

function getPageNumbers(currentPage, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const pages = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  if (start > 2) pages.push('ellipsis-start');
  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }
  if (end < totalPages - 1) pages.push('ellipsis-end');
  pages.push(totalPages);

  return pages;
}

export default function Pagination({
  currentPage,
  totalItems,
  pageSize = 8,
  onPageChange,
}) {
  if (!totalItems || totalItems <= pageSize) {
    return null;
  }

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startRecord = (safePage - 1) * pageSize + 1;
  const endRecord = Math.min(safePage * pageSize, totalItems);
  const pages = getPageNumbers(safePage, totalPages);

  return (
    <nav className="qms-pagination" aria-label="Table pagination">
      <div className="qms-pagination-info">
        Showing <strong>{startRecord}–{endRecord}</strong> of <strong>{totalItems}</strong>
      </div>

      <div className="qms-pagination-controls">
        <button
          type="button"
          className="qms-page-btn"
          onClick={() => onPageChange(safePage - 1)}
          disabled={safePage <= 1}
          aria-label="Previous page"
        >
          <ChevronLeft size={15} />
          <span>Previous</span>
        </button>

        {pages.map((item) =>
          typeof item === 'string' ? (
            <span key={item} className="qms-page-ellipsis" aria-hidden="true">
              &hellip;
            </span>
          ) : (
            <button
              key={item}
              type="button"
              className={`qms-page-btn${item === safePage ? ' is-active' : ''}`}
              onClick={() => onPageChange(item)}
              aria-label={`Page ${item}`}
              aria-current={item === safePage ? 'page' : undefined}
            >
              {item}
            </button>
          )
        )}

        <button
          type="button"
          className="qms-page-btn"
          onClick={() => onPageChange(safePage + 1)}
          disabled={safePage >= totalPages}
          aria-label="Next page"
        >
          <span>Next</span>
          <ChevronRight size={15} />
        </button>

        <span className="qms-page-summary">
          Page {safePage} of {totalPages}
        </span>
      </div>
    </nav>
  );
}


// ==============================================================================
// Tooltip Component — QMS
// Portal-based, viewport-aware, keyboard-accessible animated tooltip
// ==============================================================================

import React, { useState, useRef, useEffect, useId, useCallback } from 'react';
import { createPortal } from 'react-dom';
import './Tooltip.css';

const SHOW_DELAY_MS = 130;
const HIDE_DELAY_MS = 70;

export default function Tooltip({ content, children, disabled = false }) {
  const [visible, setVisible] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0, placement: 'top', arrowLeft: '50%' });

  const triggerRef = useRef(null);
  const showTimerRef = useRef(null);
  const hideTimerRef = useRef(null);
  const tooltipId = useId();

  const clearTimers = useCallback(() => {
    if (showTimerRef.current) {
      clearTimeout(showTimerRef.current);
      showTimerRef.current = null;
    }
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const placement = rect.top < 54 ? 'bottom' : 'top';
    const top = placement === 'top' ? rect.top - 9 : rect.bottom + 9;

    const centerX = rect.left + rect.width / 2;
    const margin = 84;
    const clampedLeft = Math.min(Math.max(centerX, margin), window.innerWidth - margin);
    const arrowOffset = centerX - clampedLeft;

    setCoords({
      top,
      left: clampedLeft,
      placement,
      arrowLeft: `calc(50% + ${arrowOffset}px)`,
    });
  }, []);

  const show = useCallback(() => {
    if (disabled || !content) return;
    clearTimers();
    showTimerRef.current = setTimeout(() => {
      updatePosition();
      setVisible(true);
    }, SHOW_DELAY_MS);
  }, [disabled, content, clearTimers, updatePosition]);

  const hide = useCallback((immediate = false) => {
    clearTimers();
    if (immediate) {
      setVisible(false);
      return;
    }
    hideTimerRef.current = setTimeout(() => {
      setVisible(false);
    }, HIDE_DELAY_MS);
  }, [clearTimers]);

  useEffect(() => {
    if (!visible) return undefined;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        hide(true);
      }
    };

    const handleScrollOrResize = () => {
      hide(true);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [visible, hide]);

  useEffect(() => () => clearTimers(), [clearTimers]);

  if (!content || !React.isValidElement(children)) {
    return children;
  }

  const childProps = children.props || {};

  const mergedTrigger = React.cloneElement(children, {
    ref: (node) => {
      triggerRef.current = node;
      if (typeof children.ref === 'function') {
        children.ref(node);
      } else if (children.ref && typeof children.ref === 'object') {
        children.ref.current = node;
      }
    },
    'aria-describedby': visible ? tooltipId : childProps['aria-describedby'],
    'aria-label': childProps['aria-label'] || content,
    onMouseEnter: (e) => {
      show();
      if (childProps.onMouseEnter) childProps.onMouseEnter(e);
    },
    onMouseLeave: (e) => {
      hide(false);
      if (childProps.onMouseLeave) childProps.onMouseLeave(e);
    },
    onFocus: (e) => {
      if (e.target && e.target.matches && e.target.matches(':focus-visible')) {
        updatePosition();
        setVisible(true);
      }
      if (childProps.onFocus) childProps.onFocus(e);
    },
    onBlur: (e) => {
      hide(true);
      if (childProps.onBlur) childProps.onBlur(e);
    },
    onClick: (e) => {
      hide(true);
      if (childProps.onClick) childProps.onClick(e);
    },
  });

  return (
    <>
      {mergedTrigger}
      {visible &&
        createPortal(
          <div
            id={tooltipId}
            role="tooltip"
            className="qms-tooltip"
            data-placement={coords.placement}
            style={{ top: `${coords.top}px`, left: `${coords.left}px` }}
          >
            <span>{content}</span>
            <span className="qms-tooltip-arrow" style={{ left: coords.arrowLeft }} aria-hidden="true" />
          </div>,
          document.body
        )}
    </>
  );
}


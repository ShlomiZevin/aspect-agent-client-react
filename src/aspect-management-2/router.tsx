/* eslint-disable react-refresh/only-export-components -- a re-export of react-router-dom by design */
/**
 * react-router-dom for Aspect Management 2. Itzik's screens navigate with absolute paths
 * ('/cockpit', `/tasks/${id}`), written for an app served at the root. Here the app lives at
 * /aspect/management-2 inside the platform's router, which cannot nest a second router with its
 * own basename — so these wrappers prefix absolute paths, and his files only import from here.
 */
import { forwardRef, useCallback } from 'react';
import {
  Link as RRLink, NavLink as RRNavLink, Navigate as RRNavigate, useNavigate as rrUseNavigate,
  type LinkProps, type NavLinkProps, type NavigateProps, type NavigateOptions, type To,
} from 'react-router-dom';

export * from 'react-router-dom';

export const BASE = '/aspect/management-2';

/** '/x' → '/aspect/management-2/x'; relative paths and objects pass through. */
export function fix(to: To): To {
  if (typeof to !== 'string' || !to.startsWith('/') || to.startsWith(BASE)) return to;
  return to === '/' ? BASE : BASE + to;
}

export function useNavigate() {
  const navigate = rrUseNavigate();
  return useCallback((to: To | number, options?: NavigateOptions) => {
    if (typeof to === 'number') navigate(to);
    else navigate(fix(to), options);
  }, [navigate]);
}

export const Link = forwardRef<HTMLAnchorElement, LinkProps>((props, ref) => <RRLink ref={ref} {...props} to={fix(props.to)} />);
Link.displayName = 'Link';

export const NavLink = forwardRef<HTMLAnchorElement, NavLinkProps>((props, ref) => <RRNavLink ref={ref} {...props} to={fix(props.to)} />);
NavLink.displayName = 'NavLink';

export function Navigate(props: NavigateProps) {
  return <RRNavigate {...props} to={fix(props.to)} />;
}

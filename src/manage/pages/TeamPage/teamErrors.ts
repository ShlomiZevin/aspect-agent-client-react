/** The team page's refusals: the server's own Hebrew sentence, else the generic one. */

import { ManageApiError } from '../../../services/manageService';
import type { ManageErrorCode } from '../../../types/manage';
import { COPY } from '../../copy';

const TEAM_CODES: ManageErrorCode[] = [
  'bad_email', 'domain_not_email', 'nothing_chosen', 'own_switch', 'not_in_team',
  'last_builder', 'last_manager', 'person_exists', 'builder_lock_off',
];

export function teamErrorText(err: unknown): string {
  if (err instanceof ManageApiError && err.code && TEAM_CODES.includes(err.code) && err.message) return err.message;
  return COPY.actionFailed;
}

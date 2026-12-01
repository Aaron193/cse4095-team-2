// Task P3-D3: change the password (PATCH /api/me with the current and the new one). The
// server ends the player's other sessions. A wrong current password is shown beside it.
import { useState } from 'react';
import type { FormEvent } from 'react';
import { useAuth } from '../../auth/AuthContext.tsx';
import { passwordError, PASSWORD_MAX, PASSWORD_MIN } from '../../auth/validation.ts';
import { Button } from '../../components/ui/Button.tsx';
import { PasswordField } from '../../components/ui/PasswordField.tsx';
import { describeAccountError } from './accountErrors.ts';
import type { AccountErrorText } from './accountErrors.ts';

const NONE: AccountErrorText = { fields: {}, form: null };

export function PasswordForm() {
  const { updateMe } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [errors, setErrors] = useState<AccountErrorText>(NONE);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaved(false);
    const fields: AccountErrorText['fields'] = {};
    if (current === '') fields.currentPassword = 'Enter your current password.';
    const nextProblem = passwordError(next, 'register');
    if (nextProblem) fields.newPassword = nextProblem;
    if (Object.keys(fields).length > 0) {
      setErrors({ fields, form: null });
      return;
    }
    setErrors(NONE);
    setSaving(true);
    try {
      await updateMe({ currentPassword: current, newPassword: next });
      setCurrent('');
      setNext('');
      setSaved(true);
    } catch (error) {
      setErrors(describeAccountError(error, 'currentPassword'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      className="profile__form"
      aria-labelledby="profile-password-title"
      onSubmit={submit}
      noValidate
    >
      <h3 id="profile-password-title">Password</h3>
      <PasswordField
        label="Current password"
        autoComplete="current-password"
        value={current}
        error={errors.fields.currentPassword}
        onChange={(event) => setCurrent(event.target.value)}
      />
      <PasswordField
        label="New password"
        autoComplete="new-password"
        value={next}
        hint={`${PASSWORD_MIN} to ${PASSWORD_MAX} characters.`}
        error={errors.fields.newPassword}
        onChange={(event) => setNext(event.target.value)}
      />
      {errors.form ? (
        <p className="profile__form-error" role="alert">
          {errors.form}
        </p>
      ) : null}
      {saved ? (
        <p className="profile__form-done" role="status">
          Password changed. Your other sessions were logged out.
        </p>
      ) : null}
      <Button type="submit" variant="primary" loading={saving}>
        Change password
      </Button>
    </form>
  );
}

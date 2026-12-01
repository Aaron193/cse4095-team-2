// Task P3-D3: change the display name (PATCH /api/me), with the R5 limit checked first and
// the server's errors shown.
import { useState } from 'react';
import type { FormEvent } from 'react';
import type { User } from '@daily-delve/shared';
import { useAuth } from '../../auth/AuthContext.tsx';
import { DISPLAY_NAME_MAX } from '../../auth/validation.ts';
import { Button } from '../../components/ui/Button.tsx';
import { TextField } from '../../components/ui/TextField.tsx';
import { describeAccountError } from './accountErrors.ts';
import type { AccountErrorText } from './accountErrors.ts';

const NONE: AccountErrorText = { fields: {}, form: null };

export function DisplayNameForm({ user }: { user: User }) {
  const { updateMe } = useAuth();
  const [name, setName] = useState(user.displayName);
  const [errors, setErrors] = useState<AccountErrorText>(NONE);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaved(false);
    const displayName = name.trim();
    if (displayName === '') {
      setErrors({ fields: { displayName: 'Enter a display name.' }, form: null });
      return;
    }
    if (displayName.length > DISPLAY_NAME_MAX) {
      setErrors({
        fields: { displayName: `Use at most ${DISPLAY_NAME_MAX} characters.` },
        form: null,
      });
      return;
    }
    setErrors(NONE);
    setSaving(true);
    try {
      const updated = await updateMe({ displayName });
      setName(updated.displayName);
      setSaved(true);
    } catch (error) {
      setErrors(describeAccountError(error, 'displayName'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      className="profile__form"
      aria-labelledby="profile-name-title"
      onSubmit={submit}
      noValidate
    >
      <h3 id="profile-name-title">Display name</h3>
      <TextField
        label="Display name"
        value={name}
        maxLength={DISPLAY_NAME_MAX + 10}
        hint={`Shown on the leaderboard. 1 to ${DISPLAY_NAME_MAX} characters.`}
        error={errors.fields.displayName}
        onChange={(event) => {
          setName(event.target.value);
          setSaved(false);
        }}
      />
      {errors.form ? (
        <p className="profile__form-error" role="alert">
          {errors.form}
        </p>
      ) : null}
      {saved ? (
        <p className="profile__form-done" role="status">
          Display name saved.
        </p>
      ) : null}
      <Button type="submit" variant="primary" loading={saving}>
        Save name
      </Button>
    </form>
  );
}

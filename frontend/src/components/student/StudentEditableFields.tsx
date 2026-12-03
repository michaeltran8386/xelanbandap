import { PhoneSchema, type StudentProfile } from '@shared/contracts/ojt-contract';
import { CheckCircle2, Plus, Save, X } from 'lucide-react';
import { useEffect, useState, type KeyboardEvent } from 'react';
import { ojtApiClient } from '../../api/ojt-client';

type Editable = Pick<StudentProfile, 'phone' | 'skills' | 'gpa'>;

const fieldClass =
  'mt-1 w-full rounded-lg border px-3 py-2 text-base text-[#002941] focus:outline-none focus:ring-2 focus:ring-[#002941]';

/**
 * Phone, skills and optional GPA: editable by the student until the NV are submitted
 * (afterwards the locked snapshot is what companies see). Renders grid cells of the parent form.
 */
export function StudentEditableFields({ profile, locked }: { profile: Editable; locked: boolean }) {
  const [phone, setPhone] = useState(profile.phone);
  const [gpaText, setGpaText] = useState(profile.gpa === undefined ? '' : String(profile.gpa));
  const [skills, setSkills] = useState<string[]>(profile.skills);
  const [skillDraft, setSkillDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<{ phone?: string; gpa?: string; skills?: string; form?: string }>({});
  const [saved, setSaved] = useState(false);

  // Follow the stored profile when it changes elsewhere (e.g. after saving or a CV upload).
  useEffect(() => {
    setPhone(profile.phone);
    setGpaText(profile.gpa === undefined ? '' : String(profile.gpa));
    setSkills(profile.skills);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.phone, profile.gpa, JSON.stringify(profile.skills)]);

  const gpaValue = gpaText.trim() === '' ? null : Number(gpaText.trim().replace(',', '.'));
  const dirty =
    phone.trim() !== profile.phone ||
    (gpaValue ?? undefined) !== profile.gpa ||
    skills.join('\u0000') !== profile.skills.join('\u0000');

  const addSkill = () => {
    const value = skillDraft.trim().replace(/\s+/g, ' ');
    if (!value) return;
    if (value.length > 40) return setErrors((e) => ({ ...e, skills: 'Mỗi kỹ năng tối đa 40 ký tự.' }));
    if (skills.length >= 20) return setErrors((e) => ({ ...e, skills: 'Tối đa 20 kỹ năng.' }));
    if (!skills.some((s) => s.toLowerCase() === value.toLowerCase())) setSkills([...skills, value]);
    setSkillDraft('');
    setErrors((e) => ({ ...e, skills: undefined }));
    setSaved(false);
  };

  const onSkillKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addSkill();
    } else if (e.key === 'Backspace' && !skillDraft && skills.length) {
      setSkills(skills.slice(0, -1));
    }
  };

  const save = async () => {
    const next: typeof errors = {};
    const phoneCheck = PhoneSchema.safeParse(phone);
    if (!phoneCheck.success) next.phone = phoneCheck.error.issues[0]?.message ?? 'Số điện thoại không hợp lệ.';
    if (gpaValue !== null && (!Number.isFinite(gpaValue) || gpaValue < 0 || gpaValue > 4)) {
      next.gpa = 'GPA từ 0 đến 4, hoặc để trống.';
    }
    setErrors(next);
    if (next.phone || next.gpa) return;

    setBusy(true);
    setSaved(false);
    try {
      await ojtApiClient.updateMyProfile({ phone, skills, gpa: gpaValue });
      setSaved(true);
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Không lưu được hồ sơ.' });
    } finally {
      setBusy(false);
    }
  };

  const touch = () => setSaved(false);
  const readOnlyClass = 'border-[#DCE7EC] bg-[#F4F8FA]';

  return (
    <>
      <div>
        <label htmlFor="profile-gpa" className="block text-xs font-bold text-[#334E5C]">
          GPA tích lũy <span className="font-normal text-[#5B8797]">(không bắt buộc)</span>
        </label>
        <input
          id="profile-gpa"
          inputMode="decimal"
          readOnly={locked}
          value={gpaText}
          placeholder={locked ? 'Chưa có' : 'VD: 3.25'}
          onChange={(e) => {
            setGpaText(e.target.value);
            touch();
          }}
          aria-invalid={Boolean(errors.gpa)}
          className={`${fieldClass} tabular-nums ${locked ? readOnlyClass : errors.gpa ? 'border-[#FD6E6E]' : 'border-[#DCE7EC]'}`}
        />
        {errors.gpa && <p role="alert" className="mt-1 text-xs font-semibold text-[#9F2C2C]">{errors.gpa}</p>}
      </div>

      <div>
        <label htmlFor="profile-phone" className="block text-xs font-bold text-[#334E5C]">Số điện thoại</label>
        <input
          id="profile-phone"
          type="tel"
          autoComplete="tel"
          readOnly={locked}
          value={phone}
          onChange={(e) => {
            setPhone(e.target.value);
            touch();
          }}
          aria-invalid={Boolean(errors.phone)}
          className={`${fieldClass} tabular-nums ${locked ? readOnlyClass : errors.phone ? 'border-[#FD6E6E]' : 'border-[#DCE7EC]'}`}
        />
        {errors.phone && <p role="alert" className="mt-1 text-xs font-semibold text-[#9F2C2C]">{errors.phone}</p>}
      </div>

      <div className="sm:col-span-2">
        <label htmlFor="profile-skill" className="block text-xs font-bold text-[#334E5C]">Kỹ năng chuyên môn</label>
        <div className={`mt-1.5 flex flex-wrap items-center gap-1.5 rounded-lg border p-2.5 ${locked ? readOnlyClass : 'border-[#DCE7EC] bg-white'}`}>
          {skills.length === 0 && locked && <span className="text-xs text-[#5B8797]">Chưa có kỹ năng</span>}
          {skills.map((skill) => (
            <span key={skill} className="inline-flex items-center gap-1 rounded-md border border-[#DCE7EC] bg-white px-2.5 py-1 text-xs font-semibold text-[#002941]">
              {skill}
              {!locked && (
                <button
                  type="button"
                  aria-label={`Xóa kỹ năng ${skill}`}
                  onClick={() => {
                    setSkills(skills.filter((s) => s !== skill));
                    touch();
                  }}
                  className="grid h-6 w-6 place-items-center rounded text-[#5B8797] hover:bg-[#EEF5F7] hover:text-[#9F2C2C]"
                >
                  <X size={12} aria-hidden="true" />
                </button>
              )}
            </span>
          ))}
          {!locked && (
            <span className="flex min-w-[180px] flex-1 items-center gap-1">
              <input
                id="profile-skill"
                value={skillDraft}
                onChange={(e) => setSkillDraft(e.target.value)}
                onKeyDown={onSkillKey}
                placeholder={skills.length ? 'Thêm kỹ năng…' : 'VD: React, SQL, Python… (Enter để thêm)'}
                className="min-h-9 flex-1 rounded-md px-2 text-base text-[#002941] focus:outline-none"
              />
              <button
                type="button"
                onClick={addSkill}
                disabled={!skillDraft.trim()}
                aria-label="Thêm kỹ năng"
                className="grid h-9 w-9 place-items-center rounded-md border border-[#DCE7EC] text-[#002941] disabled:opacity-40"
              >
                <Plus size={16} aria-hidden="true" />
              </button>
            </span>
          )}
        </div>
        {errors.skills && <p role="alert" className="mt-1 text-xs font-semibold text-[#9F2C2C]">{errors.skills}</p>}
      </div>

      {!locked && (
        <div className="flex flex-wrap items-center justify-end gap-3 sm:col-span-2">
          {errors.form && <p role="alert" className="text-xs font-semibold text-[#9F2C2C]">{errors.form}</p>}
          {saved && !dirty && (
            <p role="status" className="flex items-center gap-1 text-xs font-semibold text-emerald-800">
              <CheckCircle2 size={14} aria-hidden="true" /> Đã lưu hồ sơ
            </p>
          )}
          <button
            type="button"
            onClick={() => void save()}
            disabled={busy || !dirty}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#002941] px-4 text-sm font-bold text-white hover:bg-[#003b5c] disabled:opacity-50"
          >
            <Save size={16} aria-hidden="true" />
            {busy ? 'Đang lưu…' : 'Lưu thay đổi'}
          </button>
        </div>
      )}
    </>
  );
}

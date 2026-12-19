import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";

export function AssignTechnicianForm({ current, technicians, loading, submit }: {
  current?: string; technicians: { id: string; fullName: string }[];
  loading: boolean; submit: React.FormEventHandler<HTMLFormElement>;
}) {
  const candidates = technicians.filter(person => person.id !== current);
  return (
    <form name="assign" onSubmit={submit} className="space-y-3">
      <Select id="technicianId" name="technicianId" label="کارشناس فنی فعال" required
        options={[{ value: "", label: candidates.length ? "انتخاب کارشناس" : "کارشناس دیگری در دسترس نیست" },
          ...candidates.map(p => ({ value: p.id, label: p.fullName }))]} />
      <Button loading={loading} disabled={!candidates.length}>{current ? "تغییر کارشناس" : "ارجاع درخواست"}</Button>
    </form>
  );
}

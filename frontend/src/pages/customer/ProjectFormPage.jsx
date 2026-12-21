import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Building2, CalendarDays, Lightbulb, MapPin } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { ErrorState, PageHeader, Spinner } from "../../components/ui/Feedback";
import { Input, Select, Textarea } from "../../components/ui/FormControls";
import { RoomIllustration } from "../../components/illustrations/RoomIllustration";
import { LocationField } from "../../components/maps/LocationField";
import { useToast } from "../../context/ToastContext";
import { projectService } from "../../services";
import { PROJECT_STATUSES, PROPERTY_TYPES } from "../../utils/constants";
import { formatCurrency } from "../../utils/format";
import { rules, validate } from "../../utils/validation";

const EMPTY = { name: "", location: "", locationLat: null, locationLng: null, propertyType: "Apartment", description: "", budget: "", startDate: "", status: "Draft" };

const schema = {
  name: [rules.required("Project name"), rules.minLength(3, "Project name")],
  location: [rules.required("Project location")],
  propertyType: [rules.required("Property type")],
  budget: [rules.positive("Estimated budget"), rules.range(1000, 100000000, "Estimated budget")],
};

/** Create and edit project (route: /projects/new and /projects/:id/edit). */
export default function ProjectFormPage() {
  const { id } = useParams();
  const editing = Boolean(id);
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(editing);
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();
  const toast = useToast();

  useEffect(() => {
    if (!editing) return;
    projectService
      .get(id)
      .then((p) => setValues({ name: p.name, location: p.location || "", locationLat: p.locationLat ?? null, locationLng: p.locationLng ?? null, propertyType: p.propertyType, description: p.description || "", budget: p.budget ?? "", startDate: p.startDate || "", status: p.status }))
      .catch(setLoadError)
      .finally(() => setLoading(false));
  }, [id, editing]);

  const set = (field) => (e) => {
    setValues((v) => ({ ...v, [field]: e.target.value }));
    if (errors[field]) setErrors((er) => ({ ...er, [field]: undefined }));
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const found = validate(values, schema);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      const payload = { ...values, name: values.name.trim(), location: values.location.trim(), budget: values.budget === "" ? "" : Number(values.budget) };
      if (!editing) delete payload.status;
      const saved = editing ? await projectService.update(id, payload) : await projectService.create(payload);
      toast.success(editing ? "Project details saved." : "Now add the rooms you want to design.", editing ? undefined : "Project created");
      navigate(`/projects/${saved.id}`);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Spinner label="Loading project…" />;
  if (loadError) return <ErrorState error={loadError} />;

  return (
    <>
      <button onClick={() => navigate(-1)} className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-muted hover:text-forest">
        <ArrowLeft className="size-4" /> Back
      </button>
      <PageHeader eyebrow={editing ? "Edit project" : "New project"} title={editing ? values.name || "Edit project" : "Create a new project"} subtitle="Tell us about the property. You can add rooms, photos and designs next." />

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <Card as="form" onSubmit={onSubmit} noValidate className="p-6 sm:p-8">
          <div className="grid gap-5 sm:grid-cols-2">
            <Input className="sm:col-span-2" label="Project name" placeholder="e.g. My Dream Home" value={values.name} onChange={set("name")} error={errors.name} required maxLength={120} />
            <LocationField
              label="Project location"
              required
              error={errors.location}
              value={{ text: values.location, lat: values.locationLat, lng: values.locationLng }}
              onChange={(loc) => {
                setValues((v) => ({ ...v, location: loc.text ?? "", locationLat: loc.lat ?? null, locationLng: loc.lng ?? null }));
                if (errors.location) setErrors((er) => ({ ...er, location: undefined }));
              }}
            />
            <Select label="Property type" options={PROPERTY_TYPES} value={values.propertyType} onChange={set("propertyType")} error={errors.propertyType} required />
            <Input
              label="Estimated budget"
              type="number"
              min="0"
              step="1000"
              placeholder="e.g. 500000"
              suffix="INR"
              value={values.budget}
              onChange={set("budget")}
              error={errors.budget}
              hint={values.budget > 0 ? formatCurrency(Number(values.budget)) : "Total you plan to spend"}
            />
            <Input label="Project start date" type="date" icon={CalendarDays} value={values.startDate} onChange={set("startDate")} />
            {editing && <Select label="Status" options={PROJECT_STATUSES} value={values.status} onChange={set("status")} />}
            <Textarea className="sm:col-span-2" label="Project description" placeholder="What do you want to change? Any must-haves, constraints or inspiration?" value={values.description} onChange={set("description")} maxLength={2000} hint={`${values.description.length}/2000`} />
          </div>
          <div className="mt-8 flex flex-col-reverse gap-3 border-t border-line pt-6 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={() => navigate(-1)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving} icon={Building2}>
              {editing ? "Save changes" : "Create project"}
            </Button>
          </div>
        </Card>

        <aside className="space-y-5">
          <Card className="overflow-hidden">
            <div className="aspect-[16/10]">
              <RoomIllustration variant="living" tint="#E3E8E1" />
            </div>
            <div className="p-5">
              <p className="font-bold text-forest">{values.name || "Your project"}</p>
              <p className="text-sm text-muted">
                {values.propertyType}
                {values.location && ` · ${values.location}`}
              </p>
              {values.budget > 0 && <p className="mt-3 text-lg font-bold text-forest">{formatCurrency(Number(values.budget))}</p>}
            </div>
          </Card>
          <Card className="bg-sage-lighter p-5">
            <p className="flex items-center gap-2 font-semibold text-forest">
              <Lightbulb className="size-4 text-gold" /> What happens next
            </p>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-charcoal/75">
              <li>Add rooms with their dimensions.</li>
              <li>Upload photos and generate AI concepts.</li>
              <li>Choose materials and compare suppliers.</li>
              <li>Review the budget and estimated total.</li>
            </ol>
          </Card>
        </aside>
      </div>
    </>
  );
}

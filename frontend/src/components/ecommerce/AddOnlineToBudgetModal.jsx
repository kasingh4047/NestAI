import { useEffect, useState } from "react";
import { PackagePlus } from "lucide-react";
import { Modal } from "../ui/Modal";
import { Button } from "../ui/Button";
import { Input, Select } from "../ui/FormControls";
import { useToast } from "../../context/ToastContext";
import { budgetService, projectService } from "../../services";
import { formatCurrency } from "../../utils/format";
import { effectiveTotal } from "./OnlineOffers";

/** Adds an online listing to a project's budget, keeping a snapshot of today's price. */
export function AddOnlineToBudgetModal({ pending, onClose }) {
  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState("");
  const [roomId, setRoomId] = useState("");
  const [qty, setQty] = useState(1);
  const [saving, setSaving] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (!pending) return;
    setQty(Math.max(Number(pending.qty) || 1, pending.offer.moq || 1));
    projectService.list().then((list) => {
      setProjects(list);
      setProjectId((id) => id || list[0]?.id || "");
    });
  }, [pending]);

  const project = projects.find((p) => p.id === projectId);
  useEffect(() => setRoomId(""), [projectId]);

  if (!pending) return null;
  const { offer, group } = pending;
  const total = effectiveTotal(offer, qty);

  const save = async () => {
    setSaving(true);
    try {
      await budgetService.addOnlineItem(projectId, { offer, quantity: qty, roomId, category: group.product.category });
      toast.success(`${offer.title} from ${offer.platformName} added to ${project?.name}'s budget.`, "Added to budget");
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Add to project budget"
      subtitle={`${offer.title} · ${offer.platformName}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button icon={PackagePlus} onClick={save} loading={saving} disabled={!projectId}>
            Add to budget
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Project" value={projectId} onChange={(e) => setProjectId(e.target.value)} options={projects.map((p) => ({ value: p.id, label: p.name }))} placeholder={projects.length ? undefined : "No projects yet"} />
        <Select
          label="Room"
          value={roomId}
          onChange={(e) => setRoomId(e.target.value)}
          options={[{ value: "", label: "Whole project" }, ...(project?.rooms || []).map((r) => ({ value: r.id, label: r.name }))]}
        />
        <Input
          label="Quantity"
          type="number"
          min={offer.moq || 1}
          value={qty}
          onChange={(e) => setQty(e.target.value)}
          suffix={offer.unit}
          hint={offer.moq > 1 ? `Minimum order ${offer.moq} ${offer.unit}` : undefined}
        />
        <div className="rounded-2xl bg-sage-lighter p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Estimated cost</p>
          <p className="mt-1 text-2xl font-bold text-forest">{formatCurrency(total)}</p>
          <p className="text-xs text-muted">
            {formatCurrency(offer.price)}/{offer.unit} · {offer.deliveryCharge ? `${formatCurrency(offer.deliveryCharge)} delivery` : "free delivery"}
          </p>
        </div>
      </div>
      <p className="mt-4 text-xs text-muted">
        The budget keeps today's {offer.sample ? "sample " : ""}price as a snapshot. Buy on {offer.platformName}'s website — prices and stock can change.
      </p>
    </Modal>
  );
}

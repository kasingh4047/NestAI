import { DEFAULT_LABOUR_RATE, GST_RATE } from "./constants";
import { fromPaise, toPaise } from "./format";

/**
 * Budget arithmetic in integer paise to avoid floating-point drift.
 * (The Spring Boot backend will repeat this with BigDecimal; this is the preview/mock calculation.)
 *
 * line: { quantity, unitPrice, deliveryCharge, supplierId, category }
 * Delivery: one charge per supplier order (the highest charge among that supplier's lines).
 * Labour: a percentage of the non-furniture material cost (installation work).
 * Tax: GST on materials + furniture + labour + delivery. Additional charges are added after tax.
 */
export function computeBudget(lines, { labourRate = DEFAULT_LABOUR_RATE, additionalCharges = 0, taxRate = GST_RATE } = {}) {
  let materials = 0;
  let furniture = 0;
  const deliveryBySupplier = new Map();
  const lineTotals = lines.map((line) => {
    const amount = Math.round(Number(line.quantity || 0) * toPaise(line.unitPrice));
    if (line.category === "Furniture") furniture += amount;
    else materials += amount;
    if (line.supplierId) {
      const charge = toPaise(line.deliveryCharge);
      deliveryBySupplier.set(line.supplierId, Math.max(deliveryBySupplier.get(line.supplierId) || 0, charge));
    }
    return fromPaise(amount);
  });
  const delivery = [...deliveryBySupplier.values()].reduce((a, b) => a + b, 0);
  const labour = Math.round(materials * labourRate);
  const taxable = materials + furniture + labour + delivery;
  const tax = Math.round(taxable * taxRate);
  const additional = toPaise(additionalCharges);
  const total = taxable + tax + additional;
  return {
    lineTotals,
    materials: fromPaise(materials),
    furniture: fromPaise(furniture),
    labour: fromPaise(labour),
    labourRate,
    delivery: fromPaise(delivery),
    tax: fromPaise(tax),
    taxRate,
    additional: fromPaise(additional),
    total: fromPaise(total),
  };
}

/** Total purchase cost of one supplier offer = quantity × unit price + delivery charge. */
export const offerTotal = (offer, quantity) =>
  fromPaise(Math.round(Number(quantity) * toPaise(offer.unitPrice)) + toPaise(offer.deliveryCharge));

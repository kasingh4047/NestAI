package com.nestai.service;

import java.util.List;
import java.util.Locale;

import org.springframework.stereotype.Component;

import com.nestai.dto.GenerateDesignRequest;

/**
 * Builds image prompts for one room brief. Each job produces three variants so customers get
 * genuinely different concepts to compare.
 */
@Component
public class DesignPromptBuilder {

    public enum Variant {
        SIGNATURE("Signature", "Follow the brief closely, balanced and timeless.",
                "A faithful take on your brief with balanced, timeless choices."),
        SOFT("Soft", "A lighter, airier interpretation: paler tones, natural textures, more open floor space and soft daylight.",
                "A lighter, airier interpretation with more open floor space."),
        STATEMENT("Statement", "A bolder interpretation: one dramatic feature wall, richer contrast and a statement light fitting.",
                "A bolder alternative with a feature wall and stronger contrast.");

        final String label;
        final String direction;
        final String summary;

        Variant(String label, String direction, String summary) {
            this.label = label;
            this.direction = direction;
            this.summary = summary;
        }

        public String label() {
            return label;
        }

        public String summary() {
            return summary;
        }
    }

    public String build(GenerateDesignRequest req, Variant variant, boolean fromPhoto) {
        var room = req.room();
        String type = room.type().toLowerCase(Locale.ROOT);
        StringBuilder p = new StringBuilder();

        if (fromPhoto) {
            p.append("Redesign the interior of the room shown in this photo as a ").append(type).append(". ")
             .append("Keep the room's architecture exactly as it is: the same walls, windows, doors, ceiling height, ")
             .append("floor plan and camera viewpoint. Change only the furniture, finishes, colours, lighting and decor. ");
        } else {
            p.append("Photorealistic interior design visualisation of a ").append(type).append(", ")
             .append("eye-level wide-angle view from the doorway. ");
        }

        p.append("Room size: ").append(fmt(room.length())).append(" x ").append(fmt(room.width())).append(' ').append(unitWord(room.unit()));
        if (room.height() != null) {
            p.append(", ceiling height ").append(fmt(room.height())).append(' ').append(unitWord(room.unit()));
        }
        p.append(". Furniture must be realistically scaled to this size. ");

        p.append("Interior style: ").append(req.style()).append(". ");
        p.append("Colour palette: ").append(req.palette().name()).append(" (").append(String.join(", ", req.palette().colors())).append("). ");

        List<String> materials = req.materials();
        if (materials != null && !materials.isEmpty()) {
            p.append("Preferred materials: ").append(String.join(", ", materials)).append(". ");
        }
        if (req.budget() != null) {
            p.append(budgetHint(req.budget())).append(' ');
        }
        p.append("Design direction: ").append(variant.direction).append(' ');

        String extra = sanitize(req.instructions());
        if (!extra.isEmpty()) {
            p.append("Customer notes: ").append(extra).append(' ');
        }

        p.append("Natural daylight, realistic materials and textures, professional interior photography. ")
         .append("No people, no text, no logos, no watermarks.");
        return p.toString();
    }

    /** Free text from customers: collapse whitespace and cap length. */
    static String sanitize(String text) {
        if (text == null) {
            return "";
        }
        String clean = text.replaceAll("[\\p{Cntrl}&&[^\\n]]", " ").replaceAll("\\s+", " ").trim();
        return clean.length() > 500 ? clean.substring(0, 500) : clean;
    }

    private static String budgetHint(double budgetInr) {
        if (budgetInr < 150_000) {
            return "Budget-conscious finishes and ready-made furniture.";
        }
        if (budgetInr < 600_000) {
            return "Mid-range quality finishes and furniture.";
        }
        return "Premium, high-end finishes and bespoke furniture.";
    }

    private static String unitWord(String unit) {
        return "m".equals(unit) ? "metres" : "feet";
    }

    private static String fmt(Double v) {
        return v == Math.rint(v) ? String.valueOf(v.longValue()) : String.valueOf(v);
    }
}

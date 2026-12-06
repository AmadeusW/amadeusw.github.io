const FRACTIONS = { 0.125: "⅛", 0.25: "¼", 0.333: "⅓", 0.375: "⅜", 0.5: "½", 0.625: "⅝", 0.667: "⅔", 0.75: "¾", 0.875: "⅞" };

function format(value) {
    let whole = Math.floor(value);
    const frac = value - whole;
    if (frac > 0.98) whole++;
    else if (frac >= 0.02) {
        const glyph = Object.entries(FRACTIONS).find(([f]) => Math.abs(f - frac) < 0.02)?.[1];
        if (glyph) return (whole || "") + glyph;
        return String(Math.round(value * 100) / 100);
    }
    return String(whole);
}

document.querySelectorAll(".recipe").forEach(recipe => {
    const scale = recipe.querySelector(".scale");
    const update = () => {
        const n = Number(scale.querySelector(":checked").value);
        recipe.querySelectorAll("data").forEach(d => d.textContent = format(d.value * n));
    };
    scale.hidden = false;
    scale.addEventListener("change", update);
    update();
});

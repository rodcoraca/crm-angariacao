import Button from "../ui/Button";
import Loading from "./Loading";

export function getVisiblePageNumbers(currentPage, totalPages) {
  const safeTotal = Math.max(1, Number(totalPages) || 1);
  const safeCurrent = Math.min(Math.max(1, Number(currentPage) || 1), safeTotal);

  if (safeTotal <= 7) {
    return Array.from({ length: safeTotal }, (_, index) => index + 1);
  }

  const pages = new Set([
    1,
    safeCurrent,
    safeTotal,
    safeCurrent - 1,
    safeCurrent - 2,
    safeCurrent + 1,
    safeCurrent + 2
  ]);
  const nextPages = Array.from(pages)
    .filter((page) => page >= 1 && page <= safeTotal)
    .sort((a, b) => a - b);

  const compact = [];
  for (let index = 0; index < nextPages.length; index += 1) {
    const page = nextPages[index];
    const previous = nextPages[index - 1];
    const next = nextPages[index + 1];

    if (previous !== undefined && page - previous > 1) {
      compact.push("ellipsis");
    }
    compact.push(page);
    if (next !== undefined && next - page > 1) {
      compact.push("ellipsis");
    }
  }
  return compact;
}

export default function PaginationControls({
  currentPage,
  totalPages,
  onPageChange,
  disabled = false,
  loading = false
}) {
  const safeTotalPages = Math.max(1, Number(totalPages) || 1);
  const safeCurrentPage = Math.min(Math.max(1, Number(currentPage) || 1), safeTotalPages);
  const visiblePages = getVisiblePageNumbers(safeCurrentPage, safeTotalPages);
  const buttonStyle = { whiteSpace: "nowrap", minWidth: "120px" };

  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, flexWrap: "wrap" }}>
      <Button
        variant="ghost"
        style={buttonStyle}
        disabled={disabled || safeCurrentPage === 1}
        onClick={() => onPageChange(Math.max(1, safeCurrentPage - 1))}
      >
        ← Anterior
      </Button>

      {visiblePages.map((pageOrEllipsis, index) => {
        if (pageOrEllipsis === "ellipsis") {
          return (
            <span key={`ellipsis-${index}`} style={{ padding: "0 4px", color: "#6b7280" }}>
              ...
            </span>
          );
        }

        const pageNumber = Number(pageOrEllipsis);
        const isActive = pageNumber === safeCurrentPage;
        return (
          <Button
            key={`page-${pageNumber}`}
            variant={isActive ? "primary" : "ghost"}
            disabled={disabled}
            style={{
              minWidth: "36px",
              padding: "0 10px",
              borderRadius: 6,
              fontWeight: isActive ? 700 : 500,
              background: isActive ? "#0d2c4d" : undefined,
              color: isActive ? "#fff" : undefined
            }}
            onClick={() => {
              if (pageNumber !== safeCurrentPage) onPageChange(pageNumber);
            }}
          >
            {pageNumber}
          </Button>
        );
      })}

      <Button
        variant="ghost"
        style={buttonStyle}
        disabled={disabled || safeCurrentPage >= safeTotalPages}
        onClick={() => onPageChange(Math.min(safeTotalPages, safeCurrentPage + 1))}
      >
        Seguinte →
      </Button>
      {loading ? <Loading label="A carregar página..." style={{ padding: "6px 0" }} /> : null}
    </div>
  );
}

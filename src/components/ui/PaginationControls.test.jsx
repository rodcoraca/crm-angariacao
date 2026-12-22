import "@testing-library/jest-dom";
import { fireEvent, render, screen } from "@testing-library/react";
import PaginationControls from "./PaginationControls";

jest.mock("../ui/Button", () => {
  return function MockButton({ children, onClick, disabled, style }) {
    return <button type="button" onClick={onClick} disabled={disabled} style={style}>{children}</button>;
  };
});

jest.mock("./Loading", () => {
  return function MockLoading({ label }) {
    return <span>{label}</span>;
  };
});

test("renders previous ellipsis numbered pages and next", () => {
  const onPageChange = jest.fn();
  render(
    <PaginationControls
      currentPage={5}
      totalPages={12}
      onPageChange={onPageChange}
    />
  );

  expect(screen.getByText("← Anterior")).toBeInTheDocument();
  expect(screen.getByText("Seguinte →")).toBeInTheDocument();
  expect(screen.getAllByText("...").length).toBeGreaterThan(0);
  fireEvent.click(screen.getByRole("button", { name: "6" }));
  expect(onPageChange).toHaveBeenCalledWith(6);
});

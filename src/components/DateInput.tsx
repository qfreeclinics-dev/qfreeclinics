"use client";
import type { InputHTMLAttributes } from "react";
import { dmy } from "@/lib/time";

/** A date box that always reads 31-12-2026. The real date input lies invisible on top, so tapping opens the phone's calendar. */
export default function DateInput(props: InputHTMLAttributes<HTMLInputElement> & { value: string }) {
  return (
    <span className="datefield">
      <input
        {...props}
        type="date"
        onClick={(e) => {
          try {
            e.currentTarget.showPicker(); // needed on a computer; phones open it by themselves
          } catch {
            /* already open, or not supported */
          }
        }}
      />
      <span className="dateshow" aria-hidden="true">{props.value ? dmy(props.value) : "DD-MM-YYYY"}<i>📅</i></span>
    </span>
  );
}

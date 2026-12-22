import { createContext, useCallback, useContext, useMemo, useState } from "react";
import Icon from "../../icons/Icon.jsx";

const ToastContext = createContext(() => {});

/**
 * The short confirmation that an action went through, or did not.
 *
 * `useToast()` returns the push function itself, so it is called directly:
 *
 *     const toast = useToast();
 *     toast("Invoice cancelled");
 *     toast(error?.message || "Could not save that.", "error");
 *
 * Nine pages used to call `toast.show(...)` instead. The context has only
 * ever held a function, so `.show` was undefined and every one of those
 * threw — including inside catch blocks, where the handler for a failed
 * save failed in turn and took the page down with it. Those are now calls
 * to `toast`.
 *
 * `tone` is the second argument and exists because seventeen of those call
 * sites were already passing `"error"` and being ignored. Rendering "Could
 * not delete that" beside a green tick is its own small lie.
 */
const DURATION_MS = { success: 3200, error: 5200 };

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);

  const push = useCallback((message, tone = "success") => {
    const id = Math.random().toString(36).slice(2);
    setItems((current) => [...current, { id, message, tone }]);
    // An error stays longer than a confirmation: "saved" needs a glance,
    // "could not save, and here is why" needs reading.
    setTimeout(
      () => setItems((current) => current.filter((item) => item.id !== id)),
      DURATION_MS[tone] || DURATION_MS.success
    );
  }, []);

  const value = useMemo(() => push, [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {/* assertive, not polite: a failure that a screen reader announces
          only after whatever is already queued has been read out is a
          failure the person acts on too late. */}
      <div className="toasts" aria-live="assertive">
        {items.map((item) => {
          const failed = item.tone === "error";
          return (
            <div
              key={item.id}
              className={failed ? "toast toast--error" : "toast"}
              role={failed ? "alert" : "status"}
            >
              <Icon name={failed ? "alertCircle" : "checkCircle"} size={17} />
              {item.message}
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

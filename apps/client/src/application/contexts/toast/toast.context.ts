import {
  createContextSelector,
  createContextSetter,
  createSelectiveContext,
} from "react-selective-context";
import type { ToastState } from "../../../domain/states/toast.state";

export const ToastContext = createSelectiveContext<ToastState>();

export const useToast = createContextSelector(ToastContext);

export const useSetToast = createContextSetter(ToastContext);

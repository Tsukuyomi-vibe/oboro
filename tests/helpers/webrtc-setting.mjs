// Synthetic ChromeSetting model: an extension override is separate from the
// underlying browser preference and can be hidden by another controller.
export function webRtcSetting({ permission = false, value = "default", control = null } = {}) {
  const state = { permission, value, control, ownValue: undefined, forcedValue: "default", getFault: false, setFault: false, clearFault: false, dropSet: false, calls: [] };
  const check = () => { if (!state.permission) throw Error("synthetic permission denial"); };
  const setting = {
    async get(details) {
      check(); if (state.getFault) throw Error("synthetic get fault");
      state.calls.push(["get", details]);
      return { value: state.control ? state.forcedValue : state.ownValue ?? state.value,
        levelOfControl: state.control ?? (state.ownValue === undefined ? "controllable_by_this_extension" : "controlled_by_this_extension") };
    },
    async set(details) {
      check(); state.calls.push(["set", details]);
      if (state.setFault) throw Error("synthetic set fault");
      if (!state.dropSet) state.ownValue = details.value;
    },
    async clear(details) {
      check(); state.calls.push(["clear", details]);
      if (state.clearFault) throw Error("synthetic clear fault");
      state.ownValue = undefined;
    }
  };
  return { state, setting };
}

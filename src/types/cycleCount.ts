export const queueStatuses = {
  assigned: ["CYCLE_CNT_CREATED", "CYCLE_CNT_IN_PRGS"],
  pendingReview: ["CYCLE_CNT_CMPLTD"],
  closed: ["CYCLE_CNT_CLOSED", "CYCLE_CNT_CNCL"],
};

export type CountQueue = keyof typeof queueStatuses;

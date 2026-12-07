import { api, commonUtil, useSolrSearch } from "@common";

export interface UserLogin {
  userLoginId: string;
  partyId?: string;
  firstName?: string;
  lastName?: string;
  groupName?: string;
}

const pageSize = 20;

async function directory(params: Record<string, string | number>): Promise<UserLogin[]> {
  const response = await api({ url: "oms/users", method: "GET", params: {
    fieldsToSelect: "partyId,userLoginId,firstName,lastName,groupName", orderByField: "userLoginId", ...params,
  } });
  if(commonUtil.hasError(response) || !Array.isArray(response.data)) {throw response;}

  return response.data;
}

async function loginsForParties(partyIds: string[]) {
  const users: UserLogin[] = [];
  if(!partyIds.length) {return users;}
  for(let pageIndex = 0; ; pageIndex++) {
    const page = await directory({ partyId: partyIds.join(","), partyId_op: "in", pageIndex, pageSize: 100 });
    users.push(...page);
    if(page.length < 100) {return users;}
  }
}

export function useUserLoginSearch() {
  const { runSolrQuery, escapeSolrSpecialChars } = useSolrSearch();

  async function search(term: string, pageIndex: number) {
    const words = term.trim().split(/\s+/);
    const escaped = words.map(escapeSolrSpecialChars);
    // Company Users ranks EMPLOYEE documents by party, username, person name and group name.
    const [indexed, accounts] = await Promise.all([
      runSolrQuery({ json: {
        query: term ? `(${escaped.map(word => `*${word}*`).join(" OR ")}) OR "${escaped.join(" ")}"^100` : "*:*",
        filter: ["docType:EMPLOYEE"],
        params: { qf: "partyId^100 username^50 firstName^30 lastName^30 groupName^30", defType: "edismax",
          rows: pageSize, start: pageIndex * pageSize, fl: "partyId,username,firstName,lastName,groupName" },
      } }),
      directory({ ...(term && { userLoginId: words.join("%"), userLoginId_op: "contains" }), pageIndex, pageSize }),
    ]);
    if(commonUtil.hasError(indexed) || !Array.isArray(indexed.data?.response?.docs)) {throw indexed;}
    const { docs, numFound } = indexed.data.response as { docs: (Omit<UserLogin, "userLoginId"> & { username?: string })[]; numFound: number };
    // Older employee indexes have no username. Resolve those parties and include real logins missing from the index.
    const missing = docs.flatMap(doc => !doc.username && doc.partyId ? [doc.partyId] : []);
    const resolved = await loginsForParties(missing);
    const ranked = docs.flatMap(doc => doc.username ? [{ ...doc, userLoginId: doc.username }] : resolved.filter(user => user.partyId === doc.partyId));

    return { users: [...ranked, ...accounts], hasMore: (pageIndex + 1) * pageSize < numFound || accounts.length === pageSize };
  }

  return { search, loginsForParties };
}

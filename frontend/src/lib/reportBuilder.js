export function createInitialBuilderState() {
  return {
    baseTable: "",
    activeTable: "",
    selected: [],
    filters: [],
    orderDirection: "desc",
    page: 1,
    pageSize: 50,
  };
}

const SQL_BREAK_KEYWORDS = [
  "SELECT",
  "FROM",
  "WHERE",
  "GROUP BY",
  "ORDER BY",
  "LIMIT",
  "OFFSET",
  "LEFT JOIN",
  "RIGHT JOIN",
  "INNER JOIN",
  "JOIN",
  "HAVING",
];

const SQL_HIGHLIGHT_KEYWORDS = ["SELECT", "WHERE", "GROUP BY", "ORDER BY", "FROM", "JOIN", "LIMIT", "OFFSET"];

export function buildQueryPayload(state) {
  const selectedFields = state.selected
    .filter((item) => item.mode === "field")
    .map((item) => ({
      table: item.table,
      column: item.column,
      alias: item.alias,
    }));

  const aggregations = state.selected
    .filter((item) => item.mode !== "field")
    .map((item) => ({
      table: item.table,
      column: item.column,
      function: item.mode,
      alias: `${item.column}_${item.mode}`,
    }));

  const groupBy = state.selected
    .filter((item) => item.mode === "field")
    .map((item) => ({
      table: item.table,
      column: item.column,
      alias: item.alias,
    }));

  const sortTarget = aggregations[0] ?? selectedFields[0];
  const orderBy = sortTarget
    ? [
        {
          table: sortTarget.table,
          column: sortTarget.column,
          direction: state.orderDirection,
        },
      ]
    : [];

  return {
    base_table: state.baseTable,
    selected_fields: selectedFields,
    aggregations,
    filters: state.filters,
    group_by: groupBy,
    order_by: orderBy,
    page: state.page,
    page_size: state.pageSize,
  };
}

export function humanizeName(value) {
  return value
    .replaceAll("_", " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

export function isGenericColumnName(value) {
  return /^column_\d+$/i.test(value) || /^col_\d+$/i.test(value);
}

export function formatColumnLabel(value) {
  if (!value) return "Unnamed column";
  if (isGenericColumnName(value)) {
    const match = value.match(/(\d+)/);
    return `Column ${match?.[1] ?? value} (rename recommended)`;
  }
  return humanizeName(value);
}

export function formatQualifiedTableLabel(value) {
  if (!value) return "";
  const [schemaName, tableName] = value.split(".");
  if (!tableName) return humanizeName(schemaName);
  return `${humanizeName(tableName)} · ${schemaName}`;
}

export function datasetNeedsBetterLabels(columns = []) {
  if (!columns.length) return false;
  const genericCount = columns.filter((column) => isGenericColumnName(column.column_name)).length;
  return genericCount / columns.length >= 0.5;
}

export function prettyPrintSql(sql) {
  if (!sql) return "";
  let formatted = sql.replace(/\s+/g, " ").trim();
  for (const keyword of SQL_BREAK_KEYWORDS) {
    const pattern = new RegExp(`\\b${keyword.replace(" ", "\\s+")}\\b`, "gi");
    formatted = formatted.replace(pattern, `\n${keyword}`);
  }
  return formatted.replace(/^\n/, "").trim();
}

export function getSqlHighlightedParts(sql) {
  const formatted = prettyPrintSql(sql);
  if (!formatted) return [];

  const pattern = new RegExp(`\\b(${SQL_HIGHLIGHT_KEYWORDS.map((keyword) => keyword.replace(" ", "\\s+")).join("|")})\\b`, "gi");
  const matches = Array.from(formatted.matchAll(pattern));
  if (!matches.length) {
    return [{ text: formatted, highlighted: false }];
  }

  const parts = [];
  let lastIndex = 0;
  for (const match of matches) {
    const index = match.index ?? 0;
    if (index > lastIndex) {
      parts.push({ text: formatted.slice(lastIndex, index), highlighted: false });
    }
    parts.push({ text: match[0].toUpperCase(), highlighted: true });
    lastIndex = index + match[0].length;
  }
  if (lastIndex < formatted.length) {
    parts.push({ text: formatted.slice(lastIndex), highlighted: false });
  }
  return parts;
}

export function buildResultColumnLabel(column) {
  return formatColumnLabel(String(column ?? ""));
}

export function getColumnKind(column) {
  const typeName = `${column?.data_type ?? ""} ${column?.udt_name ?? ""}`.toLowerCase();
  if (/(int|numeric|decimal|double|real|float|serial|money)/.test(typeName)) {
    return "numeric";
  }
  if (/(date|time|timestamp)/.test(typeName)) {
    return "date";
  }
  if (/(bool)/.test(typeName)) {
    return "boolean";
  }
  return "text";
}

export function getStepStatus({ builderState, activeTable }) {
  const hasTable = Boolean(builderState.baseTable || activeTable);
  const hasFields = builderState.selected.length > 0;
  const hasAggregation = builderState.selected.some((item) => item.mode !== "field");
  const hasFilters = builderState.filters.length > 0;

  return [
    { id: 1, title: "Select table", active: !hasTable, complete: hasTable },
    { id: 2, title: "Select fields", active: hasTable && !hasFields, complete: hasFields },
    { id: 3, title: "Add aggregation", active: hasFields && !hasAggregation, complete: hasAggregation, optional: true },
    { id: 4, title: "Add filters", active: hasFields && !hasFilters && !hasAggregation, complete: hasFilters, optional: true },
    { id: 5, title: "Run query", active: hasFields, complete: false },
  ];
}

export function buildGuidanceHints({ builderState, activeTable }) {
  const hints = [];
  if (!builderState.baseTable) {
    hints.push("Select a table or uploaded dataset to begin.");
  }
  if (builderState.selected.length === 0) {
    hints.push("Select at least one field to start building a query.");
  }
  if (builderState.selected.length > 0 && !builderState.selected.some((item) => item.mode !== "field")) {
    hints.push("Try adding COUNT, SUM, or AVG to get insights.");
  }
  if (builderState.selected.some((item) => item.mode === "field") && activeTable?.columns?.length) {
    hints.push("Group by this field to see patterns.");
  }
  return hints;
}

export function buildQueryUsefulnessWarning({ builderState }) {
  const hasFields = builderState.selected.length > 0;
  const hasAggregation = builderState.selected.some((item) => item.mode !== "field");
  const hasFilters = builderState.filters.length > 0;
  if (hasFields && !hasAggregation && !hasFilters && builderState.selected.length <= 1) {
    return "This query may not produce useful insights. Try grouping or aggregation.";
  }
  return "";
}

export function buildResultExplanation({ builderState, activeTable }) {
  const selectedFields = builderState.selected.filter((item) => item.mode === "field");
  const aggregations = builderState.selected.filter((item) => item.mode !== "field");

  if (aggregations.length > 0 && selectedFields.length > 0) {
    const aggregation = aggregations[0];
    const field = selectedFields[0];
    const aggregationVerb = aggregation.mode === "count"
      ? "how many records appear"
      : aggregation.mode === "avg"
        ? `the average ${formatColumnLabel(aggregation.column)}`
        : `the total ${formatColumnLabel(aggregation.column)}`;
    return `This shows ${aggregationVerb} for each ${formatColumnLabel(field.column)}.`;
  }

  if (aggregations.length > 0) {
    const aggregation = aggregations[0];
    if (aggregation.mode === "count") {
      return "This shows the total number of matching records.";
    }
    if (aggregation.mode === "avg") {
      return `This shows the average value of ${formatColumnLabel(aggregation.column)}.`;
    }
    return `This shows the total value of ${formatColumnLabel(aggregation.column)}.`;
  }

  if (selectedFields.length > 0) {
    return `This shows raw values for ${selectedFields.map((field) => formatColumnLabel(field.column)).join(", ")} from ${formatQualifiedTableLabel(activeTable ? `${activeTable.table_schema}.${activeTable.table_name}` : builderState.baseTable)}.`;
  }

  return "This query result is ready to interpret once fields are selected.";
}

function normalizeQueryText(value) {
  return (value ?? "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

function singularize(value) {
  return value.endsWith("s") ? value.slice(0, -1) : value;
}

function tokenize(value) {
  return normalizeQueryText(value).split(" ").filter(Boolean);
}

function scoreMatch(question, candidate) {
  const questionText = normalizeQueryText(question);
  const tokens = tokenize(candidate);
  return tokens.reduce((score, token) => {
    if (questionText.includes(token)) return score + 2;
    if (questionText.includes(singularize(token))) return score + 1;
    return score;
  }, 0);
}

function findDisplayColumn(table) {
  if (!table?.columns?.length) return null;
  const preferredPatterns = [/name/i, /title/i, /category/i, /type/i, /status/i, /segment/i];
  for (const pattern of preferredPatterns) {
    const match = table.columns.find((column) => pattern.test(column.column_name));
    if (match) return match;
  }
  return table.columns.find((column) => getColumnKind(column) === "text") ?? table.columns[0];
}

function inferAggregation(question) {
  const normalized = normalizeQueryText(question);
  if (/(average|avg|mean)/.test(normalized)) return "avg";
  if (/(total|sum|revenue|sales|spend|amount|value)/.test(normalized)) return "sum";
  if (/(count|how many|number of)/.test(normalized)) return "count";
  return null;
}

function inferLimit(question) {
  const match = normalizeQueryText(question).match(/\b(top|first)\s+(\d+)\b/);
  return match ? Number(match[2]) : null;
}

function findBestTable(schema, question) {
  const scored = schema.tables
    .map((table) => ({
      table,
      score: scoreMatch(question, `${table.table_name} ${table.table_schema}`),
    }))
    .sort((left, right) => right.score - left.score);
  return scored[0]?.score > 0 ? scored[0].table : schema.tables[0] ?? null;
}

function findBestColumn(columns, question, kind) {
  const filtered = kind ? columns.filter((column) => getColumnKind(column) === kind) : columns;
  const scored = filtered
    .map((column) => ({
      column,
      score: scoreMatch(question, column.column_name),
    }))
    .sort((left, right) => right.score - left.score);
  return scored[0]?.score > 0 ? scored[0].column : filtered[0] ?? null;
}

function findGroupingColumn(table, question) {
  const normalized = normalizeQueryText(question);
  const byMatch = normalized.match(/\b(by|per|each)\s+([a-z0-9_ ]+)/);
  if (byMatch) {
    const phrase = byMatch[2].split(" ").slice(0, 3).join(" ");
    const directMatch = table.columns.find((column) => normalizeQueryText(column.column_name).includes(phrase.trim()));
    if (directMatch) return directMatch;
  }
  return findDisplayColumn(table);
}

function findMetricColumn(table, question, aggregation) {
  if (!table?.columns?.length) return null;
  if (aggregation === "count") {
    return table.columns[0] ?? null;
  }
  return findBestColumn(table.columns, question, "numeric");
}

function inferDateFilter(table, question) {
  const normalized = normalizeQueryText(question);
  const lastDaysMatch = normalized.match(/\blast\s+(\d+)\s+days\b/);
  if (!lastDaysMatch) return null;
  const dateColumn = findBestColumn(table.columns, question, "date");
  if (!dateColumn) return null;
  const days = Number(lastDaysMatch[1]);
  const date = new Date();
  date.setDate(date.getDate() - days);
  return {
    table: `${table.table_schema}.${table.table_name}`,
    column: dateColumn.column_name,
    operator: "gte",
    value: date.toISOString().slice(0, 10),
    logical: "AND",
  };
}

function findDateDisplayColumn(table) {
  return table?.columns?.find((column) => getColumnKind(column) === "date") ?? null;
}

function findPriceLikeColumn(table, question) {
  const preferredPatterns = [/high/i, /close/i, /price/i, /value/i, /amount/i, /open/i, /low/i];
  for (const pattern of preferredPatterns) {
    const match = table?.columns?.find((column) => pattern.test(column.column_name));
    if (match) return match;
  }
  return findBestColumn(table?.columns ?? [], question, "numeric");
}

function parseNumericValue(text) {
  const match = text.match(/[-+]?\d*\.?\d+/);
  return match ? Number(match[0]) : null;
}

function buildFilter(table, column, operator, value) {
  return {
    table: `${table.table_schema}.${table.table_name}`,
    column: column.column_name,
    operator,
    value,
    logical: "AND",
  };
}

function parseComparisonFilters(table, question) {
  const normalized = normalizeQueryText(question);
  const filters = [];
  const deferredAverageComparisons = [];
  const notes = [];

  const touchedMatch = question.match(/\b(?:touched|hit|reached)\s+['"]?(\d+(?:\.\d+)?)['"]?/i);
  if (touchedMatch) {
    const priceColumn = findPriceLikeColumn(table, question);
    const touchedValue = Number(touchedMatch[1]);
    if (priceColumn && touchedValue !== null) {
      const operator = /high/i.test(priceColumn.column_name) ? "gte" : "eq";
      filters.push(buildFilter(table, priceColumn, operator, touchedValue));
      if (operator === "gte") {
        notes.push(`Interpreted "touched ${touchedValue}" as ${formatColumnLabel(priceColumn.column_name)} reaching at least ${touchedValue}.`);
      }
    }
  }

  const averageComparisonMatch = normalized.match(/([a-z0-9_ ]+?)\s+(?:was\s+)?(greater than|above|over|less than|below|under)\s+(?:its|the)\s+average/);
  if (averageComparisonMatch) {
    const columnPhrase = averageComparisonMatch[1].trim();
    const column = findBestColumn(table.columns, columnPhrase, "numeric");
    const operator = /(less than|below|under)/.test(averageComparisonMatch[2]) ? "gt" : "gt";
    if (column) {
      deferredAverageComparisons.push({
        column: column.column_name,
        operator: /(less than|below|under)/.test(averageComparisonMatch[2]) ? "lt" : "gt",
      });
      notes.push(`Will compare ${formatColumnLabel(column.column_name)} against its average using a pre-calculated benchmark.`);
    }
  }

  const explicitComparisons = [
    { pattern: /([a-z0-9_ ]+?)\s+(?:was\s+)?greater than\s+['"]?(\d+(?:\.\d+)?)['"]?/gi, operator: "gt" },
    { pattern: /([a-z0-9_ ]+?)\s+(?:was\s+)?less than\s+['"]?(\d+(?:\.\d+)?)['"]?/gi, operator: "lt" },
    { pattern: /([a-z0-9_ ]+?)\s+(?:was\s+)?above\s+['"]?(\d+(?:\.\d+)?)['"]?/gi, operator: "gt" },
    { pattern: /([a-z0-9_ ]+?)\s+(?:was\s+)?below\s+['"]?(\d+(?:\.\d+)?)['"]?/gi, operator: "lt" },
    { pattern: /([a-z0-9_ ]+?)\s+(?:was\s+)?equal to\s+['"]?(\d+(?:\.\d+)?)['"]?/gi, operator: "eq" },
  ];

  for (const comparison of explicitComparisons) {
    let match;
    while ((match = comparison.pattern.exec(normalized)) !== null) {
      const phrase = match[1]?.trim();
      const value = parseNumericValue(match[2]);
      if (!phrase || value === null) continue;
      const column = findBestColumn(table.columns, phrase, "numeric");
      if (!column) continue;
      const alreadyExists = filters.some((filter) => filter.column === column.column_name);
      if (!alreadyExists) {
        filters.push(buildFilter(table, column, comparison.operator, value));
      }
    }
  }

  return { filters, deferredAverageComparisons, notes };
}

export function parseNaturalLanguageQuery({ question, schema, builderState }) {
  const cleanedQuestion = question?.trim();
  if (!cleanedQuestion) {
    return {
      success: false,
      message: "Ask a business question to generate a query.",
    };
  }

  const table = findBestTable(schema, cleanedQuestion);
  if (!table) {
    return {
      success: false,
      message: "I could not map that question to your schema. Try the manual builder.",
    };
  }

  const aggregation = inferAggregation(cleanedQuestion);
  const limit = inferLimit(cleanedQuestion);
  const groupColumn = findGroupingColumn(table, cleanedQuestion);
  const metricColumn = findMetricColumn(table, cleanedQuestion, aggregation);
  const dateFilter = inferDateFilter(table, cleanedQuestion);
  const comparisonFilters = parseComparisonFilters(table, cleanedQuestion);
  const normalized = normalizeQueryText(cleanedQuestion);
  const wantsTrend = /(trend|over time|by month|by day|by week|by year)/.test(normalized);
  const datesWhenIntent = /\bdates?\s+when\b/.test(normalized);
  const dateColumn = findDateDisplayColumn(table) ?? findBestColumn(table.columns, cleanedQuestion, "date");

  const selected = [];
  if ((wantsTrend || datesWhenIntent) && dateColumn) {
    selected.push({
      table: `${table.table_schema}.${table.table_name}`,
      column: dateColumn.column_name,
      alias: dateColumn.column_name,
      mode: "field",
    });
  } else if (groupColumn && /(top|by|per|each|category|categories)/.test(normalized)) {
    selected.push({
      table: `${table.table_schema}.${table.table_name}`,
      column: groupColumn.column_name,
      alias: groupColumn.column_name,
      mode: "field",
    });
  }

  if (aggregation && metricColumn) {
    selected.push({
      table: `${table.table_schema}.${table.table_name}`,
      column: metricColumn.column_name,
      alias: `${aggregation}_${metricColumn.column_name}`,
      mode: aggregation,
    });
  } else if (selected.length === 0 && groupColumn) {
    selected.push({
      table: `${table.table_schema}.${table.table_name}`,
      column: groupColumn.column_name,
      alias: groupColumn.column_name,
      mode: "field",
    });
  }

  if (selected.length === 0) {
    return {
      success: false,
      message: "I could not confidently translate that question. Try the manual builder.",
    };
  }

  const explanationParts = [];
  if (limit) explanationParts.push(`top ${limit}`);
  if (selected.some((item) => item.mode !== "field")) {
    const aggregationItem = selected.find((item) => item.mode !== "field");
    if (aggregationItem?.mode === "sum") explanationParts.push(`based on total ${formatColumnLabel(aggregationItem.column)}`);
    if (aggregationItem?.mode === "avg") explanationParts.push(`based on average ${formatColumnLabel(aggregationItem.column)}`);
    if (aggregationItem?.mode === "count") explanationParts.push("based on record count");
  }
  if (selected.some((item) => item.mode === "field")) {
    const fieldItem = selected.find((item) => item.mode === "field");
    explanationParts.unshift(`This query finds ${selected.some((item) => item.mode === "field") ? formatColumnLabel(fieldItem.column).toLowerCase() : "results"}`);
  } else {
    explanationParts.unshift("This query summarizes matching records");
  }

  const filters = [
    ...(dateFilter ? [dateFilter] : []),
    ...comparisonFilters.filters,
  ];

  const explanation = `${explanationParts.join(" ")}.`.replace(/\s+/g, " ").trim();
  const warning = comparisonFilters.deferredAverageComparisons.length > 0
    ? "Average comparisons were resolved using a benchmark query before building the final filter."
    : "";

  return {
    success: true,
    builderState: {
      ...builderState,
      baseTable: `${table.table_schema}.${table.table_name}`,
      activeTable: `${table.table_schema}.${table.table_name}`,
      selected,
      filters,
      orderDirection: wantsTrend ? "asc" : "desc",
      page: 1,
      pageSize: limit ?? builderState.pageSize,
    },
    explanation,
    message: "Natural language query applied to the builder.",
    warning,
    notes: comparisonFilters.notes,
    deferredAverageComparisons: comparisonFilters.deferredAverageComparisons,
  };
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

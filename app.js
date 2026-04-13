(function () {
  const CATEGORY_PRIORITY = ["浮动阈值", "无阈值", "150元阈值", "130元阈值"];
  const PRESET_ROTATIONS = [10, 20, 30, 40];
  const FILTER_STORAGE_KEY = "rotation-helper.manual-filters.v1";
  const UI_SETTINGS_STORAGE_KEY = "rotation-helper.ui-settings.v1";
  const WORKBOOK_DB_NAME = "rotation-helper-workbook-db";
  const WORKBOOK_STORE_NAME = "workbooks";
  const WORKBOOK_RECORD_KEY = "latest";
  const STATUS_FILTER_OPTIONS = ["全部", "新增", "持有", "移出", "过滤"];
  const savedUiSettings = loadSavedUiSettings();
  const SHEET_ALIASES = {
    yesterday: ["昨天排名", "昨日排名"],
    today: ["今天排名", "今日排名"],
  };
  const FIELD_MAP = {
    代码: "code",
    名称: "name",
    昨天排名: "previousRank",
    最新排名: "latestRank",
    价格: "price",
    涨幅: "changeRate",
    强赎提示: "redeemWarning",
  };
  const ACTION_MAP = {
    新增: "加入",
    持有: "保留",
    移出: "移出",
    过滤: "跳过",
  };

  const state = {
    workbookName: "",
    dataset: null,
    selectedCategory: savedUiSettings.selectedCategory || "浮动阈值",
    rotationSize: savedUiSettings.rotationSize,
    activeSheetView: savedUiSettings.activeSheetView,
    statusFilter: savedUiSettings.statusFilter,
    searchQuery: "",
    filters: loadSavedFilters(),
    hideFiltered: true,
    hideHeld: false,
    filterPanelCollapsed: true,
  };

  const refs = {
    fileInput: document.getElementById("fileInput"),
    uploadDropzone: document.querySelector(".upload-dropzone"),
    categorySelect: document.getElementById("categorySelect"),
    rotationSelect: document.getElementById("rotationSelect"),
    rotationInput: document.getElementById("rotationInput"),
    statusFilterSelect: document.getElementById("statusFilterSelect"),
    sheetViewSelect: document.getElementById("sheetViewSelect"),
    searchInput: document.getElementById("searchInput"),
    loadStatus: document.getElementById("loadStatus"),
    fileNameChip: document.getElementById("fileNameChip"),
    fileDateChip: document.getElementById("fileDateChip"),
    sheetNameChip: document.getElementById("sheetNameChip"),
    rawTableTag: document.getElementById("rawTableTag"),
    summaryGrid: document.getElementById("summaryGrid"),
    insightList: document.getElementById("insightList"),
    comparisonTableBody: document.getElementById("comparisonTableBody"),
    todayListBody: document.getElementById("todayListBody"),
    removedListBody: document.getElementById("removedListBody"),
    rawTableBody: document.getElementById("rawTableBody"),
    manualFilterForm: document.getElementById("manualFilterForm"),
    filterCodeInput: document.getElementById("filterCodeInput"),
    filterNameInput: document.getElementById("filterNameInput"),
    filterReasonInput: document.getElementById("filterReasonInput"),
    hideHeldCheckbox: document.getElementById("hideHeldCheckbox"),
    hideFilteredCheckbox: document.getElementById("hideFilteredCheckbox"),
    filterCountChip: document.getElementById("filterCountChip"),
    filterImpactChip: document.getElementById("filterImpactChip"),
    filterPanelTag: document.getElementById("filterPanelTag"),
    filterPanelToggle: document.getElementById("filterPanelToggle"),
    filterPanelBody: document.getElementById("filterPanelBody"),
    manualFilterTableBody: document.getElementById("manualFilterTableBody"),
  };

  const integerFormatter = new Intl.NumberFormat("zh-CN");
  const priceFormatter = new Intl.NumberFormat("zh-CN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  });
  const percentFormatter = new Intl.NumberFormat("zh-CN", {
    style: "percent",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  function initialize() {
    populateCategorySelect([]);
    syncRotationControls();
    refs.categorySelect.value = state.selectedCategory;
    refs.statusFilterSelect.value = state.statusFilter;
    refs.sheetViewSelect.value = state.activeSheetView;
    refs.hideFilteredCheckbox.checked = state.hideFiltered;
    refs.hideHeldCheckbox.checked = state.hideHeld;

    refs.fileInput.addEventListener("change", handleFileSelection);
    refs.uploadDropzone.addEventListener("dragover", handleDragOver);
    refs.uploadDropzone.addEventListener("dragleave", handleDragLeave);
    refs.uploadDropzone.addEventListener("drop", handleFileDrop);

    refs.categorySelect.addEventListener("change", function (event) {
      state.selectedCategory = event.target.value;
      persistUiSettings();
      render();
    });

    refs.rotationSelect.addEventListener("change", function (event) {
      if (event.target.value === "custom") {
        refs.rotationInput.focus();
        refs.rotationInput.select();
        return;
      }

      state.rotationSize = Number(event.target.value);
      syncRotationControls();
      persistUiSettings();
      render();
    });

    refs.rotationInput.addEventListener("input", function (event) {
      handleRotationInput(event.target.value, false);
    });

    refs.rotationInput.addEventListener("blur", function (event) {
      handleRotationInput(event.target.value, true);
    });

    refs.statusFilterSelect.addEventListener("change", function (event) {
      state.statusFilter = event.target.value;
      persistUiSettings();
      render();
    });

    refs.sheetViewSelect.addEventListener("change", function (event) {
      state.activeSheetView = event.target.value;
      persistUiSettings();
      render();
    });

    refs.searchInput.addEventListener("input", function (event) {
      state.searchQuery = event.target.value.trim();
      render();
    });

    refs.hideFilteredCheckbox.addEventListener("change", function (event) {
      state.hideFiltered = event.target.checked;
      render();
    });

    refs.hideHeldCheckbox.addEventListener("change", function (event) {
      state.hideHeld = event.target.checked;
      render();
    });

    refs.manualFilterForm.addEventListener("submit", handleManualFilterSubmit);
    refs.manualFilterTableBody.addEventListener("click", handleManualFilterTableClick);
    refs.filterPanelToggle.addEventListener("click", function () {
      state.filterPanelCollapsed = !state.filterPanelCollapsed;
      render();
    });

    render();
    restorePersistedWorkbook();
  }

  async function handleFileSelection(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) {
      return;
    }

    await loadWorkbookFile(file);
  }

  function handleDragOver(event) {
    event.preventDefault();
    refs.uploadDropzone.classList.add("dragging");
  }

  function handleDragLeave(event) {
    event.preventDefault();
    refs.uploadDropzone.classList.remove("dragging");
  }

  async function handleFileDrop(event) {
    event.preventDefault();
    refs.uploadDropzone.classList.remove("dragging");

    const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
    if (!file) {
      return;
    }

    await loadWorkbookFile(file);
  }

  async function loadWorkbookFile(file) {
    refs.loadStatus.textContent = "正在解析工作簿...";
    refs.fileNameChip.textContent = file.name;

    try {
      const buffer = await file.arrayBuffer();
      await applyWorkbookBuffer(file.name, buffer, {
        persistAfterLoad: true,
        successStatusText: "工作簿已加载",
      });
    } catch (error) {
      handleWorkbookLoadFailure(error);
    }
  }

  async function restorePersistedWorkbook() {
    try {
      const persistedWorkbook = await loadPersistedWorkbook();
      if (!persistedWorkbook) {
        return;
      }

      refs.loadStatus.textContent = "正在恢复上次工作簿...";
      refs.fileNameChip.textContent = persistedWorkbook.fileName;
      await applyWorkbookBuffer(persistedWorkbook.fileName, persistedWorkbook.buffer, {
        persistAfterLoad: false,
        successStatusText: "已恢复上次工作簿",
      });
    } catch (error) {
      console.warn("恢复上次工作簿失败。", error);
      await clearPersistedWorkbook();
      handleWorkbookLoadFailure(error);
    }
  }

  async function applyWorkbookBuffer(fileName, buffer, options) {
    const workbook = XLSX.read(buffer, {
      type: "array",
      cellDates: false,
    });

    const dataset = buildDataset(workbook);
    state.workbookName = fileName;
    state.dataset = dataset;

    const categoryOptions = dataset.meta.categories;
    const nextCategory = categoryOptions.includes(state.selectedCategory)
      ? state.selectedCategory
      : categoryOptions.includes("浮动阈值")
        ? "浮动阈值"
        : categoryOptions[0] || "";

    state.selectedCategory = nextCategory;
    state.searchQuery = "";

    syncRotationControls();
    refs.sheetViewSelect.value = state.activeSheetView;
    refs.statusFilterSelect.value = state.statusFilter;
    refs.searchInput.value = "";
    populateCategorySelect(categoryOptions);
    refs.categorySelect.value = nextCategory;

    refs.sheetNameChip.textContent =
      "已识别：" + dataset.meta.yesterdaySheetName + " / " + dataset.meta.todaySheetName;
    refs.fileDateChip.textContent = buildFileDateLabel(fileName);
    refs.loadStatus.textContent = options.successStatusText;
    persistUiSettings();

    if (options.persistAfterLoad) {
      await persistWorkbook(fileName, buffer);
    }

    render();
  }

  function handleWorkbookLoadFailure(error) {
    console.error(error);
    state.dataset = null;
    refs.loadStatus.textContent = "解析失败";
    refs.sheetNameChip.textContent = "请确认文件中存在昨天排名 / 今天排名 Sheet";
    refs.fileDateChip.textContent = "未识别更新日期";
    renderFailure(error instanceof Error ? error.message : "未知错误");
  }

  function handleRotationInput(rawValue, forceNormalize) {
    const value = String(rawValue || "").trim();

    if (!value) {
      if (!forceNormalize) {
        return;
      }

      state.rotationSize = 10;
      syncRotationControls();
      render();
      return;
    }

    const parsed = Math.round(Number(value));
    if (!Number.isFinite(parsed)) {
      if (forceNormalize) {
        syncRotationControls();
      }
      return;
    }

    if (!forceNormalize && (parsed < 1 || parsed > 40)) {
      return;
    }

    state.rotationSize = Math.min(40, Math.max(1, parsed));
    syncRotationControls();
    persistUiSettings();
    render();
  }

  function handleManualFilterSubmit(event) {
    event.preventDefault();

    const entry = normalizeManualFilterEntry({
      code: refs.filterCodeInput.value,
      name: refs.filterNameInput.value,
      reason: refs.filterReasonInput.value,
    });

    if (!entry.reason) {
      window.alert("请填写过滤理由。");
      refs.filterReasonInput.focus();
      return;
    }

    if (!entry.code && !entry.name) {
      window.alert("请至少填写代码或名称。");
      refs.filterCodeInput.focus();
      return;
    }

    if (hasDuplicateManualFilter(entry)) {
      window.alert("这条过滤规则已经存在。");
      return;
    }

    state.filters = state.filters.concat([
      {
        id: createFilterId(),
        code: entry.code,
        name: entry.name,
        reason: entry.reason,
      },
    ]);

    persistFilters(state.filters);
    refs.manualFilterForm.reset();
    refs.filterCodeInput.focus();
    render();
  }

  function handleManualFilterTableClick(event) {
    const button = event.target.closest("[data-remove-filter-id]");
    if (!button) {
      return;
    }

    const targetId = button.getAttribute("data-remove-filter-id");
    state.filters = state.filters.filter(function (entry) {
      return entry.id !== targetId;
    });

    persistFilters(state.filters);
    render();
  }

  function buildDataset(workbook) {
    const yesterdaySheetName = resolveSheetName(workbook.SheetNames, SHEET_ALIASES.yesterday);
    const todaySheetName = resolveSheetName(workbook.SheetNames, SHEET_ALIASES.today);

    if (!yesterdaySheetName || !todaySheetName) {
      throw new Error("未找到“昨天排名”或“今天排名”对应的 Sheet。");
    }

    const yesterday = parseRankingSheet(workbook.Sheets[yesterdaySheetName], yesterdaySheetName);
    const today = parseRankingSheet(workbook.Sheets[todaySheetName], todaySheetName);
    const categories = Array.from(
      new Set(Object.keys(yesterday.groups).concat(Object.keys(today.groups)))
    ).sort(categorySort);

    if (categories.length === 0) {
      throw new Error("目标 Sheet 中没有解析到有效的分类列。");
    }

    return {
      meta: {
        categories: categories,
        yesterdaySheetName: yesterdaySheetName,
        todaySheetName: todaySheetName,
      },
      yesterday: yesterday,
      today: today,
    };
  }

  function resolveSheetName(sheetNames, aliases) {
    for (let index = 0; index < aliases.length; index += 1) {
      const exactMatch = sheetNames.find(function (name) {
        return name === aliases[index];
      });

      if (exactMatch) {
        return exactMatch;
      }
    }

    return sheetNames.find(function (name) {
      return aliases.some(function (alias) {
        return name.indexOf(alias) >= 0;
      });
    });
  }

  function parseRankingSheet(sheet, sheetName) {
    const rows = XLSX.utils.sheet_to_json(sheet, {
      header: 1,
      raw: true,
      defval: null,
      blankrows: false,
    });

    if (rows.length < 3) {
      throw new Error(sheetName + " 数据行不足，无法识别。");
    }

    const maxColumns = rows.reduce(function (max, row) {
      return Math.max(max, row.length);
    }, 0);
    const firstRow = rows[0] || [];
    const secondRow = rows[1] || [];
    const groupDefs = buildGroupDefinitions(firstRow, secondRow, maxColumns);
    const groups = {};

    groupDefs.forEach(function (groupDef) {
      const headers = secondRow.slice(groupDef.start, groupDef.end).map(function (header) {
        return normalizeText(header);
      });
      const records = [];

      for (let rowIndex = 2; rowIndex < rows.length; rowIndex += 1) {
        const row = rows[rowIndex] || [];
        const segment = row.slice(groupDef.start, groupDef.end);

        if (!segment.some(hasValue)) {
          continue;
        }

        const record = {
          sheetName: sheetName,
          category: groupDef.name,
          rowNumber: rowIndex + 1,
        };

        headers.forEach(function (headerLabel, offset) {
          const fieldName = FIELD_MAP[headerLabel];
          if (!fieldName) {
            return;
          }

          record[fieldName] = segment[offset];
        });

        record.code = normalizeCode(record.code);
        record.name = normalizeText(record.name);
        record.previousRank = normalizeNumber(record.previousRank);
        record.latestRank = normalizeNumber(record.latestRank);
        record.price = normalizeNumber(record.price);
        record.changeRate = normalizeNumber(record.changeRate);
        record.redeemWarning = normalizeText(record.redeemWarning);
        record.key = buildRecordKey(record);

        if (!record.code && !record.name) {
          continue;
        }

        records.push(record);
      }

      groups[groupDef.name] = records.sort(sortByLatestRank);
    });

    return {
      sheetName: sheetName,
      groups: groups,
    };
  }

  function buildGroupDefinitions(firstRow, secondRow, maxColumns) {
    const defs = [];
    let current = null;

    for (let column = 0; column < maxColumns; column += 1) {
      const groupLabel = normalizeText(firstRow[column]);
      if (groupLabel) {
        if (current) {
          current.end = column;
        }

        current = {
          name: groupLabel,
          start: column,
          end: maxColumns,
        };
        defs.push(current);
      }
    }

    defs.forEach(function (def, index) {
      def.end = index < defs.length - 1 ? defs[index + 1].start : maxColumns;
    });

    return defs.filter(function (def) {
      const headers = secondRow.slice(def.start, def.end).map(function (value) {
        return normalizeText(value);
      });

      return headers.some(hasValue) && headers.some(function (header) {
        return FIELD_MAP[header];
      });
    });
  }

  function computeViewModel() {
    if (!state.dataset || !state.selectedCategory) {
      return null;
    }

    const filterLookup = buildFilterLookup(state.filters);
    const yesterdayAll = annotateRecords(
      state.dataset.yesterday.groups[state.selectedCategory] || [],
      filterLookup
    );
    const todayAll = annotateRecords(
      state.dataset.today.groups[state.selectedCategory] || [],
      filterLookup
    );

    const yesterdaySelection = buildRotationSelection(yesterdayAll, state.rotationSize);
    const todaySelection = buildRotationSelection(todayAll, state.rotationSize);
    const yesterdayAllMap = mapByKey(yesterdayAll);
    const todayAllMap = mapByKey(todayAll);
    const yesterdayEffectiveMap = mapByKey(yesterdaySelection.effective);
    const todayEffectiveMap = mapByKey(todaySelection.effective);

    const comparisonCoreRows = buildComparisonCoreRows(
      yesterdaySelection.effective,
      todaySelection.effective,
      yesterdayAllMap,
      todayAllMap,
      yesterdayEffectiveMap,
      todayEffectiveMap
    );
    const comparisonFilteredRows = buildComparisonFilteredRows(
      yesterdaySelection.skipped,
      todaySelection.skipped,
      yesterdayAllMap,
      todayAllMap
    );
    const comparisonRows = comparisonCoreRows
      .concat(state.hideFiltered ? [] : comparisonFilteredRows)
      .filter(function (row) {
        const statusMatch =
          state.statusFilter === "全部" || row.status === state.statusFilter;
        return statusMatch && matchesSearch(row, state.searchQuery);
      })
      .sort(sortComparisonRows);

    const todayRows = buildTodayRows(
      todaySelection,
      yesterdayAllMap,
      yesterdayEffectiveMap
    )
      .filter(function (row) {
        return (!state.hideFiltered || !row.isFiltered) && matchesSearch(row, state.searchQuery);
      })
      .sort(sortTodayRows);

    const removedRows = yesterdaySelection.effective
      .filter(function (record) {
        return !todayEffectiveMap.has(record.key);
      })
      .map(function (record) {
        const todayRecord = todayAllMap.get(record.key) || null;
        return {
          key: record.key,
          code: record.code,
          name: record.name,
          yesterdayRank: record.latestRank,
          todayRank: todayRecord ? todayRecord.latestRank : null,
          status: "移出",
          isFiltered: record.isFiltered,
          filterReason: record.filterReason,
        };
      })
      .filter(function (row) {
        return (!state.hideFiltered || !row.isFiltered) && matchesSearch(row, state.searchQuery);
      })
      .sort(function (left, right) {
        return compareNullableNumber(left.yesterdayRank, right.yesterdayRank);
      });

    const rawSheetRecords =
      state.activeSheetView === "today" ? todayAll.slice() : yesterdayAll.slice();
    const rawRows = rawSheetRecords
      .filter(function (record) {
        return (!state.hideFiltered || !record.isFiltered) && matchesSearch(record, state.searchQuery);
      })
      .sort(sortByLatestRank);

    const retainedCount = countIntersection(yesterdayEffectiveMap, todayEffectiveMap);
    const addedCount = todaySelection.effective.length - retainedCount;
    const removedCount = yesterdaySelection.effective.length - retainedCount;

    return {
      comparisonRows: comparisonRows,
      comparisonCoreRows: comparisonCoreRows,
      todayRows: todayRows,
      removedRows: removedRows,
      rawRows: rawRows,
      summary: {
        yesterdayCount: yesterdaySelection.effective.length,
        todayCount: todaySelection.effective.length,
        retainedCount: retainedCount,
        addedCount: addedCount,
        removedCount: removedCount,
        filteredYesterdayCount: yesterdaySelection.skipped.length,
        filteredTodayCount: todaySelection.skipped.length,
        filterRuleCount: state.filters.length,
      },
    };
  }

  function buildComparisonCoreRows(
    yesterdayEffective,
    todayEffective,
    yesterdayAllMap,
    todayAllMap,
    yesterdayEffectiveMap,
    todayEffectiveMap
  ) {
    return uniqueKeys(todayEffective.concat(yesterdayEffective)).map(function (key) {
      const yesterdayRecord = yesterdayAllMap.get(key) || null;
      const todayRecord = todayAllMap.get(key) || null;
      const inYesterdayTop = yesterdayEffectiveMap.has(key);
      const inTodayTop = todayEffectiveMap.has(key);

      return {
        key: key,
        code: (todayRecord && todayRecord.code) || (yesterdayRecord && yesterdayRecord.code) || "",
        name: (todayRecord && todayRecord.name) || (yesterdayRecord && yesterdayRecord.name) || "",
        yesterdayRank:
          yesterdayRecord && yesterdayRecord.latestRank != null
            ? yesterdayRecord.latestRank
            : null,
        todayRank:
          todayRecord && todayRecord.latestRank != null ? todayRecord.latestRank : null,
        price: pickDisplayValue(todayRecord, yesterdayRecord, "price"),
        changeRate: pickDisplayValue(todayRecord, yesterdayRecord, "changeRate"),
        redeemWarning: pickDisplayValue(todayRecord, yesterdayRecord, "redeemWarning"),
        filterReason: pickDisplayValue(todayRecord, yesterdayRecord, "filterReason"),
        isFiltered: false,
        status: inYesterdayTop && inTodayTop ? "持有" : inTodayTop ? "新增" : "移出",
        action: inYesterdayTop && inTodayTop ? ACTION_MAP.持有 : inTodayTop ? ACTION_MAP.新增 : ACTION_MAP.移出,
        rankDelta: calculateRankDelta(
          yesterdayRecord && yesterdayRecord.latestRank != null
            ? yesterdayRecord.latestRank
            : null,
          todayRecord && todayRecord.latestRank != null ? todayRecord.latestRank : null
        ),
      };
    });
  }

  function buildComparisonFilteredRows(
    yesterdaySkipped,
    todaySkipped,
    yesterdayAllMap,
    todayAllMap
  ) {
    return uniqueKeys(todaySkipped.concat(yesterdaySkipped)).map(function (key) {
      const yesterdayRecord = yesterdayAllMap.get(key) || null;
      const todayRecord = todayAllMap.get(key) || null;

      return {
        key: key,
        code: (todayRecord && todayRecord.code) || (yesterdayRecord && yesterdayRecord.code) || "",
        name: (todayRecord && todayRecord.name) || (yesterdayRecord && yesterdayRecord.name) || "",
        yesterdayRank:
          yesterdayRecord && yesterdayRecord.latestRank != null
            ? yesterdayRecord.latestRank
            : null,
        todayRank:
          todayRecord && todayRecord.latestRank != null ? todayRecord.latestRank : null,
        price: pickDisplayValue(todayRecord, yesterdayRecord, "price"),
        changeRate: pickDisplayValue(todayRecord, yesterdayRecord, "changeRate"),
        redeemWarning: pickDisplayValue(todayRecord, yesterdayRecord, "redeemWarning"),
        filterReason: pickDisplayValue(todayRecord, yesterdayRecord, "filterReason"),
        isFiltered: true,
        status: "过滤",
        action: ACTION_MAP.过滤,
        rankDelta: calculateRankDelta(
          yesterdayRecord && yesterdayRecord.latestRank != null
            ? yesterdayRecord.latestRank
            : null,
          todayRecord && todayRecord.latestRank != null ? todayRecord.latestRank : null
        ),
      };
    });
  }

  function buildTodayRows(todaySelection, yesterdayAllMap, yesterdayEffectiveMap) {
    const effectiveRows = todaySelection.effective.map(function (record) {
      const yesterdayRecord = yesterdayAllMap.get(record.key) || null;
      const yesterdayRank =
        yesterdayRecord && yesterdayRecord.latestRank != null
          ? yesterdayRecord.latestRank
          : null;

      return {
        key: record.key,
        code: record.code,
        name: record.name,
        todayRank: record.latestRank,
        status: yesterdayEffectiveMap.has(record.key) ? "持有" : "新增",
        rankDelta: calculateRankDelta(yesterdayRank, record.latestRank),
        filterReason: record.filterReason,
        isFiltered: false,
      };
    });

    const skippedRows = todaySelection.skipped.map(function (record) {
      const yesterdayRecord = yesterdayAllMap.get(record.key) || null;
      const yesterdayRank =
        yesterdayRecord && yesterdayRecord.latestRank != null
          ? yesterdayRecord.latestRank
          : null;

      return {
        key: record.key,
        code: record.code,
        name: record.name,
        todayRank: record.latestRank,
        status: "过滤",
        rankDelta: calculateRankDelta(yesterdayRank, record.latestRank),
        filterReason: record.filterReason,
        isFiltered: true,
      };
    });

    return effectiveRows.concat(skippedRows);
  }

  function buildRotationSelection(records, limit) {
    const rankedRecords = records
      .filter(function (record) {
        return record.latestRank != null;
      })
      .slice()
      .sort(sortByLatestRank);
    const effective = [];
    const skipped = [];

    for (let index = 0; index < rankedRecords.length; index += 1) {
      const record = rankedRecords[index];

      if (record.isFiltered) {
        skipped.push(record);
        continue;
      }

      effective.push(record);
      if (effective.length >= limit) {
        break;
      }
    }

    return {
      effective: effective,
      skipped: skipped,
    };
  }

  function annotateRecords(records, filterLookup) {
    return records.map(function (record) {
      const filterMeta = getFilterMeta(record, filterLookup);
      return Object.assign({}, record, filterMeta);
    });
  }

  function buildFilterLookup(filters) {
    const byCode = new Map();
    const byName = new Map();

    filters.forEach(function (entry) {
      if (entry.code) {
        pushMapValue(byCode, entry.code, entry);
      }

      if (entry.name) {
        pushMapValue(byName, normalizeNameKey(entry.name), entry);
      }
    });

    return {
      byCode: byCode,
      byName: byName,
    };
  }

  function getFilterMeta(record, filterLookup) {
    const matchedEntries = [];
    const reasonSet = new Set();

    if (record.code && filterLookup.byCode.has(record.code)) {
      matchedEntries.push.apply(matchedEntries, filterLookup.byCode.get(record.code));
    }

    const nameKey = normalizeNameKey(record.name);
    if (nameKey && filterLookup.byName.has(nameKey)) {
      matchedEntries.push.apply(matchedEntries, filterLookup.byName.get(nameKey));
    }

    matchedEntries.forEach(function (entry) {
      reasonSet.add(entry.reason);
    });

    const reasons = Array.from(reasonSet);
    return {
      isFiltered: reasons.length > 0,
      filterReason: reasons.join("；"),
    };
  }

  function render() {
    updateRawTableTag();
    refs.hideFilteredCheckbox.checked = state.hideFiltered;
    refs.hideHeldCheckbox.checked = state.hideHeld;
    const viewModel = state.dataset ? computeViewModel() : null;

    renderFilterPanel(viewModel);

    if (!viewModel) {
      return;
    }

    renderSummary(viewModel.summary);
    renderInsights(viewModel.comparisonCoreRows, viewModel.summary);
    renderComparison(viewModel.comparisonRows);
    renderTodayList(viewModel.todayRows);
    renderRemovedList(viewModel.removedRows);
    renderRawTable(viewModel.rawRows);
  }

  function renderFilterPanel(viewModel) {
    refs.filterCountChip.textContent = "当前 " + state.filters.length + " 条过滤规则";
    refs.filterPanelTag.textContent = "当前 " + state.filters.length + " 条规则";
    refs.filterPanelToggle.textContent = state.filterPanelCollapsed ? "展开过滤表" : "收起过滤表";
    refs.filterPanelToggle.setAttribute(
      "aria-expanded",
      state.filterPanelCollapsed ? "false" : "true"
    );
    refs.filterPanelBody.hidden = false;
    refs.filterPanelBody.style.display = state.filterPanelCollapsed ? "none" : "grid";

    if (state.filters.length === 0) {
      refs.filterImpactChip.textContent = "当前未设置过滤标的。";
    } else if (viewModel) {
      refs.filterImpactChip.textContent =
        "本次口径下：今日跳过 " +
        viewModel.summary.filteredTodayCount +
        " 只，昨日跳过 " +
        viewModel.summary.filteredYesterdayCount +
        " 只，轮动已自动补位。";
    } else {
      refs.filterImpactChip.textContent = "勾选隐藏后，轮动会自动补足到 N 个非过滤标的。";
    }

    if (state.filters.length === 0) {
      refs.manualFilterTableBody.innerHTML =
        '<tr><td colspan="4" class="table-empty">暂无过滤规则，可手动录入代码、名称和过滤理由。</td></tr>';
      return;
    }

    refs.manualFilterTableBody.innerHTML = state.filters
      .map(function (entry) {
        return [
          '<tr class="row-muted">',
          "<td>" + escapeHtml(entry.code || "-") + "</td>",
          "<td>" + escapeHtml(entry.name || "-") + "</td>",
          "<td>" + renderReasonText(entry.reason) + "</td>",
          '<td><button class="table-button" type="button" data-remove-filter-id="' +
            escapeHtml(entry.id) +
            '">删除</button></td>',
          "</tr>",
        ].join("");
      })
      .join("");
  }

  function renderSummary(summary) {
    refs.summaryGrid.innerHTML = [
      renderSummaryCard("昨日轮动", summary.yesterdayCount, "参与昨日前 N 对比"),
      renderSummaryCard("今日轮动", summary.todayCount, "参与今日前 N 对比"),
      renderSummaryCard("新增", summary.addedCount, "需要加入轮动名单"),
      renderSummaryCard("持有", summary.retainedCount, "继续保留在轮动名单"),
      renderSummaryCard("移出", summary.removedCount, "可以从轮动名单移出"),
    ].join("");
  }

  function renderInsights(rows, summary) {
    const rising = rows
      .filter(function (row) {
        return row.rankDelta != null && row.rankDelta > 0;
      })
      .sort(function (left, right) {
        return right.rankDelta - left.rankDelta;
      })[0];
    const falling = rows
      .filter(function (row) {
        return row.rankDelta != null && row.rankDelta < 0;
      })
      .sort(function (left, right) {
        return left.rankDelta - right.rankDelta;
      })[0];

    const insights = [
      "当前使用“" +
        state.selectedCategory +
        "”口径，对比前 " +
        state.rotationSize +
        " 名轮动名单：今日需要新增 " +
        summary.addedCount +
        " 只，移出 " +
        summary.removedCount +
        " 只，继续持有 " +
        summary.retainedCount +
        " 只。",
    ];

    if (summary.filteredYesterdayCount || summary.filteredTodayCount) {
      insights.push(
        "过滤表已生效：昨日跳过 " +
          summary.filteredYesterdayCount +
          " 只，今日跳过 " +
          summary.filteredTodayCount +
          " 只，轮动名单已自动向后补足非过滤标的。"
      );
    }

    if (rising) {
      insights.push(
        "排名提升最大的是 " +
          rising.name +
          "（" +
          rising.code +
          "），从第 " +
          rising.yesterdayRank +
          " 名上升到第 " +
          rising.todayRank +
          " 名。"
      );
    }

    if (falling) {
      insights.push(
        "排名回落最大的是 " +
          falling.name +
          "（" +
          falling.code +
          "），从第 " +
          falling.yesterdayRank +
          " 名下降到第 " +
          falling.todayRank +
          " 名。"
      );
    }

    refs.insightList.innerHTML = insights
      .map(function (text, index) {
        return (
          '<div class="insight-item' +
          (index > 0 ? " secondary" : "") +
          '">' +
          escapeHtml(text) +
          "</div>"
        );
      })
      .join("");
  }

  function renderComparison(rows) {
    const visibleRows = state.hideHeld
      ? rows.filter(function (row) {
          return row.status !== "持有";
        })
      : rows;

    if (visibleRows.length === 0) {
      refs.comparisonTableBody.innerHTML =
        '<tr><td colspan="11" class="table-empty">当前筛选条件下没有匹配项。</td></tr>';
      return;
    }

    refs.comparisonTableBody.innerHTML = visibleRows
      .map(function (row) {
        return [
          '<tr' + renderRowClass(row) + ">",
          "<td>" + renderActionBadge(row.status) + "</td>",
          "<td>" + renderStatusBadge(row.status) + "</td>",
          "<td>" + escapeHtml(row.code || "-") + "</td>",
          "<td>" + escapeHtml(row.name || "-") + "</td>",
          "<td>" + formatRank(row.yesterdayRank) + "</td>",
          "<td>" + formatRank(row.todayRank) + "</td>",
          "<td>" + renderRankDelta(row.rankDelta) + "</td>",
          "<td>" + formatPrice(row.price) + "</td>",
          "<td>" + formatChangeRate(row.changeRate) + "</td>",
          "<td>" + escapeHtml(row.redeemWarning || "-") + "</td>",
          "<td>" + renderReasonText(row.filterReason) + "</td>",
          "</tr>",
        ].join("");
      })
      .join("");
  }

  function renderTodayList(rows) {
    if (rows.length === 0) {
      refs.todayListBody.innerHTML =
        '<tr><td colspan="6" class="table-empty">当前筛选下没有今日轮动项。</td></tr>';
      return;
    }

    refs.todayListBody.innerHTML = rows
      .map(function (row) {
        return [
          '<tr' + renderRowClass(row) + ">",
          "<td>" + formatRank(row.todayRank) + "</td>",
          "<td>" + escapeHtml(row.code || "-") + "</td>",
          "<td>" + escapeHtml(row.name || "-") + "</td>",
          "<td>" + renderStatusBadge(row.status) + "</td>",
          "<td>" + renderRankDelta(row.rankDelta) + "</td>",
          "<td>" + renderReasonText(row.filterReason) + "</td>",
          "</tr>",
        ].join("");
      })
      .join("");
  }

  function renderRemovedList(rows) {
    if (rows.length === 0) {
      refs.removedListBody.innerHTML =
        '<tr><td colspan="6" class="table-empty">当前没有需要移出的标的。</td></tr>';
      return;
    }

    refs.removedListBody.innerHTML = rows
      .map(function (row) {
        return [
          '<tr' + renderRowClass(row) + ">",
          "<td>" + formatRank(row.yesterdayRank) + "</td>",
          "<td>" + escapeHtml(row.code || "-") + "</td>",
          "<td>" + escapeHtml(row.name || "-") + "</td>",
          "<td>" + formatRank(row.todayRank) + "</td>",
          '<td><span class="badge badge-remove">移出轮动</span></td>',
          "<td>" + renderReasonText(row.filterReason) + "</td>",
          "</tr>",
        ].join("");
      })
      .join("");
  }

  function renderRawTable(rows) {
    if (rows.length === 0) {
      refs.rawTableBody.innerHTML =
        '<tr><td colspan="8" class="table-empty">当前筛选下没有可展示的原始数据。</td></tr>';
      return;
    }

    refs.rawTableBody.innerHTML = rows
      .map(function (row) {
        return [
          '<tr' + renderRowClass(row) + ">",
          "<td>" + formatRank(row.latestRank) + "</td>",
          "<td>" + formatRank(row.previousRank) + "</td>",
          "<td>" + escapeHtml(row.code || "-") + "</td>",
          "<td>" + escapeHtml(row.name || "-") + "</td>",
          "<td>" + formatPrice(row.price) + "</td>",
          "<td>" + formatChangeRate(row.changeRate) + "</td>",
          "<td>" + escapeHtml(row.redeemWarning || "-") + "</td>",
          "<td>" + renderReasonText(row.filterReason) + "</td>",
          "</tr>",
        ].join("");
      })
      .join("");
  }

  function renderFailure(message) {
    renderFilterPanel(null);

    refs.summaryGrid.innerHTML = [
      renderSummaryCard("昨日轮动", "-", "解析失败"),
      renderSummaryCard("今日轮动", "-", "解析失败"),
      renderSummaryCard("新增", "-", "解析失败"),
      renderSummaryCard("持有", "-", "解析失败"),
      renderSummaryCard("移出", "-", "解析失败"),
    ].join("");
    refs.insightList.innerHTML =
      '<p class="empty-note">解析失败：' + escapeHtml(message) + "</p>";
    refs.comparisonTableBody.innerHTML =
      '<tr><td colspan="11" class="table-empty">解析失败，请检查表头结构或 Sheet 名称。</td></tr>';
    refs.todayListBody.innerHTML =
      '<tr><td colspan="6" class="table-empty">暂无数据。</td></tr>';
    refs.removedListBody.innerHTML =
      '<tr><td colspan="6" class="table-empty">暂无数据。</td></tr>';
    refs.rawTableBody.innerHTML =
      '<tr><td colspan="8" class="table-empty">暂无数据。</td></tr>';
  }

  function populateCategorySelect(categories) {
    const options = categories.length ? categories : CATEGORY_PRIORITY;
    refs.categorySelect.innerHTML = options
      .map(function (category) {
        return '<option value="' + escapeHtml(category) + '">' + escapeHtml(category) + "</option>";
      })
      .join("");
  }

  function updateRawTableTag() {
    const sheetLabel = state.activeSheetView === "today" ? "今天排名" : "昨天排名";
    const categoryLabel = state.selectedCategory || "浮动阈值";
    refs.rawTableTag.textContent = sheetLabel + " / " + categoryLabel;
  }

  function syncRotationControls() {
    refs.rotationInput.value = String(state.rotationSize);
    refs.rotationSelect.value = PRESET_ROTATIONS.includes(state.rotationSize)
      ? String(state.rotationSize)
      : "custom";
  }

  function pickDisplayValue(primaryRecord, fallbackRecord, fieldName) {
    if (primaryRecord && primaryRecord[fieldName] != null && primaryRecord[fieldName] !== "") {
      return primaryRecord[fieldName];
    }

    if (fallbackRecord && fallbackRecord[fieldName] != null && fallbackRecord[fieldName] !== "") {
      return fallbackRecord[fieldName];
    }

    return fieldName === "filterReason" ? "" : null;
  }

  function mapByKey(records) {
    return new Map(
      records.map(function (record) {
        return [record.key, record];
      })
    );
  }

  function uniqueKeys(records) {
    return Array.from(
      new Set(
        records.map(function (record) {
          return record.key;
        })
      )
    );
  }

  function countIntersection(leftMap, rightMap) {
    let count = 0;

    leftMap.forEach(function (_, key) {
      if (rightMap.has(key)) {
        count += 1;
      }
    });

    return count;
  }

  function calculateRankDelta(yesterdayRank, todayRank) {
    if (yesterdayRank == null || todayRank == null) {
      return null;
    }

    return yesterdayRank - todayRank;
  }

  function matchesSearch(record, query) {
    if (!query) {
      return true;
    }

    const normalizedQuery = query.toLowerCase();
    const fields = [
      record.code,
      record.name,
      record.redeemWarning,
      record.status,
      record.action,
      record.filterReason,
    ]
      .filter(Boolean)
      .map(function (value) {
        return String(value).toLowerCase();
      });

    return fields.some(function (value) {
      return value.indexOf(normalizedQuery) >= 0;
    });
  }

  function buildRecordKey(record) {
    if (record.code) {
      return "code:" + record.code;
    }

    return "name:" + normalizeNameKey(record.name);
  }

  function normalizeText(value) {
    if (value == null) {
      return "";
    }

    return String(value).replace(/\s+/g, " ").trim();
  }

  function normalizeCode(value) {
    if (value == null || value === "") {
      return "";
    }

    if (typeof value === "number" && Number.isFinite(value)) {
      return String(Math.trunc(value)).padStart(6, "0");
    }

    const text = normalizeText(value);
    return /^\d+$/.test(text) ? text.padStart(6, "0") : text;
  }

  function normalizeNumber(value) {
    if (value == null || value === "") {
      return null;
    }

    if (typeof value === "number" && Number.isFinite(value)) {
      return value;
    }

    const normalized = Number(String(value).replace(/,/g, "").trim());
    return Number.isFinite(normalized) ? normalized : null;
  }

  function normalizeNameKey(value) {
    return normalizeText(value).toLowerCase();
  }

  function normalizeManualFilterEntry(entry) {
    return {
      code: normalizeCode(entry.code),
      name: normalizeText(entry.name),
      reason: normalizeText(entry.reason),
    };
  }

  function hasValue(value) {
    return value != null && String(value).trim() !== "";
  }

  function hasDuplicateManualFilter(nextEntry) {
    return state.filters.some(function (entry) {
      return (
        entry.code === nextEntry.code &&
        entry.name === nextEntry.name &&
        entry.reason === nextEntry.reason
      );
    });
  }

  function createFilterId() {
    return "filter-" + Date.now() + "-" + Math.random().toString(16).slice(2, 8);
  }

  async function persistWorkbook(fileName, buffer) {
    if (!window.indexedDB) {
      return;
    }

    const db = await openWorkbookDb();
    await runObjectStoreRequest(db, "readwrite", function (store) {
      store.put({
        id: WORKBOOK_RECORD_KEY,
        fileName: fileName,
        buffer: buffer,
        savedAt: Date.now(),
      });
    });
    db.close();
  }

  async function loadPersistedWorkbook() {
    if (!window.indexedDB) {
      return null;
    }

    const db = await openWorkbookDb();
    const result = await runObjectStoreRequest(db, "readonly", function (store) {
      return store.get(WORKBOOK_RECORD_KEY);
    });
    db.close();
    return result || null;
  }

  async function clearPersistedWorkbook() {
    if (!window.indexedDB) {
      return;
    }

    const db = await openWorkbookDb();
    await runObjectStoreRequest(db, "readwrite", function (store) {
      store.delete(WORKBOOK_RECORD_KEY);
    });
    db.close();
  }

  function openWorkbookDb() {
    return new Promise(function (resolve, reject) {
      const request = window.indexedDB.open(WORKBOOK_DB_NAME, 1);

      request.onupgradeneeded = function () {
        const db = request.result;
        if (!db.objectStoreNames.contains(WORKBOOK_STORE_NAME)) {
          db.createObjectStore(WORKBOOK_STORE_NAME, { keyPath: "id" });
        }
      };

      request.onsuccess = function () {
        resolve(request.result);
      };

      request.onerror = function () {
        reject(request.error || new Error("无法打开本地工作簿缓存。"));
      };
    });
  }

  function runObjectStoreRequest(db, mode, executor) {
    return new Promise(function (resolve, reject) {
      const transaction = db.transaction(WORKBOOK_STORE_NAME, mode);
      const store = transaction.objectStore(WORKBOOK_STORE_NAME);
      const request = executor(store);

      transaction.oncomplete = function () {
        resolve(request && "result" in request ? request.result : undefined);
      };

      transaction.onerror = function () {
        reject(transaction.error || new Error("本地工作簿缓存操作失败。"));
      };

      transaction.onabort = function () {
        reject(transaction.error || new Error("本地工作簿缓存操作被中断。"));
      };
    });
  }

  function buildFileDateLabel(fileName) {
    const dateInfo = extractFileDateInfo(fileName);
    if (!dateInfo) {
      return "未识别更新日期";
    }

    return "更新日期 " + dateInfo.formatted + (dateInfo.isToday ? " · 当日" : "");
  }

  function extractFileDateInfo(fileName) {
    const matched = String(fileName || "").match(/(20\d{6})/);
    if (!matched) {
      return null;
    }

    const raw = matched[1];
    const year = raw.slice(0, 4);
    const month = raw.slice(4, 6);
    const day = raw.slice(6, 8);
    const monthNumber = Number(month);
    const dayNumber = Number(day);

    if (
      !Number.isFinite(Number(year)) ||
      !Number.isFinite(monthNumber) ||
      !Number.isFinite(dayNumber) ||
      monthNumber < 1 ||
      monthNumber > 12 ||
      dayNumber < 1 ||
      dayNumber > 31
    ) {
      return null;
    }

    const formatted = year + "-" + month + "-" + day;
    const today = new Date();
    const todayRaw =
      String(today.getFullYear()) +
      String(today.getMonth() + 1).padStart(2, "0") +
      String(today.getDate()).padStart(2, "0");

    return {
      raw: raw,
      formatted: formatted,
      isToday: raw === todayRaw,
    };
  }

  function loadSavedUiSettings() {
    try {
      const raw = window.localStorage.getItem(UI_SETTINGS_STORAGE_KEY);
      if (!raw) {
        return {
          selectedCategory: "浮动阈值",
          rotationSize: 10,
          activeSheetView: "today",
          statusFilter: "全部",
        };
      }

      const parsed = JSON.parse(raw) || {};
      return {
        selectedCategory: normalizeText(parsed.selectedCategory) || "浮动阈值",
        rotationSize: sanitizeRotationSize(parsed.rotationSize),
        activeSheetView: parsed.activeSheetView === "yesterday" ? "yesterday" : "today",
        statusFilter: STATUS_FILTER_OPTIONS.includes(parsed.statusFilter)
          ? parsed.statusFilter
          : "全部",
      };
    } catch (error) {
      console.warn("无法读取界面设置。", error);
      return {
        selectedCategory: "浮动阈值",
        rotationSize: 10,
        activeSheetView: "today",
        statusFilter: "全部",
      };
    }
  }

  function persistUiSettings() {
    try {
      window.localStorage.setItem(
        UI_SETTINGS_STORAGE_KEY,
        JSON.stringify({
          selectedCategory: state.selectedCategory,
          rotationSize: state.rotationSize,
          activeSheetView: state.activeSheetView,
          statusFilter: state.statusFilter,
        })
      );
    } catch (error) {
      console.warn("无法保存界面设置。", error);
    }
  }

  function loadSavedFilters() {
    try {
      const raw = window.localStorage.getItem(FILTER_STORAGE_KEY);
      if (!raw) {
        return [];
      }

      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return [];
      }

      return parsed
        .map(function (entry) {
          const normalized = normalizeManualFilterEntry(entry);
          return {
            id: normalizeText(entry.id) || createFilterId(),
            code: normalized.code,
            name: normalized.name,
            reason: normalized.reason,
          };
        })
        .filter(function (entry) {
          return entry.reason && (entry.code || entry.name);
        });
    } catch (error) {
      console.warn("无法读取本地过滤规则。", error);
      return [];
    }
  }

  function persistFilters(filters) {
    try {
      window.localStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(filters));
    } catch (error) {
      console.warn("无法保存本地过滤规则。", error);
    }
  }

  function pushMapValue(map, key, value) {
    if (!map.has(key)) {
      map.set(key, []);
    }

    map.get(key).push(value);
  }

  function categorySort(left, right) {
    const leftIndex = CATEGORY_PRIORITY.indexOf(left);
    const rightIndex = CATEGORY_PRIORITY.indexOf(right);
    const safeLeft = leftIndex >= 0 ? leftIndex : CATEGORY_PRIORITY.length + 1;
    const safeRight = rightIndex >= 0 ? rightIndex : CATEGORY_PRIORITY.length + 1;

    if (safeLeft !== safeRight) {
      return safeLeft - safeRight;
    }

    return left.localeCompare(right, "zh-CN");
  }

  function sortByLatestRank(left, right) {
    return compareNullableNumber(left.latestRank, right.latestRank);
  }

  function sortComparisonRows(left, right) {
    const leftToday = left.todayRank == null ? Number.MAX_SAFE_INTEGER : left.todayRank;
    const rightToday = right.todayRank == null ? Number.MAX_SAFE_INTEGER : right.todayRank;

    if (leftToday !== rightToday) {
      return leftToday - rightToday;
    }

    return compareNullableNumber(left.yesterdayRank, right.yesterdayRank);
  }

  function sortTodayRows(left, right) {
    return compareNullableNumber(left.todayRank, right.todayRank);
  }

  function compareNullableNumber(left, right) {
    const safeLeft = left == null ? Number.MAX_SAFE_INTEGER : left;
    const safeRight = right == null ? Number.MAX_SAFE_INTEGER : right;
    return safeLeft - safeRight;
  }

  function sanitizeRotationSize(value) {
    const parsed = Math.round(Number(value));
    if (!Number.isFinite(parsed)) {
      return 10;
    }

    return Math.min(40, Math.max(1, parsed));
  }

  function formatRank(value) {
    return value == null ? '<span class="muted-text">-</span>' : integerFormatter.format(value);
  }

  function formatPrice(value) {
    return value == null ? '<span class="muted-text">-</span>' : priceFormatter.format(value);
  }

  function formatChangeRate(value) {
    if (value == null) {
      return '<span class="muted-text">-</span>';
    }

    const formatted = percentFormatter.format(value);
    if (value > 0) {
      return '<span class="text-up">' + formatted + "</span>";
    }

    if (value < 0) {
      return '<span class="text-down">' + formatted + "</span>";
    }

    return '<span class="text-flat">' + formatted + "</span>";
  }

  function renderRankDelta(delta) {
    if (delta == null) {
      return '<span class="muted-text">新入 / 未上榜</span>';
    }

    if (delta > 0) {
      return '<span class="text-up">上升 ' + delta + "</span>";
    }

    if (delta < 0) {
      return '<span class="text-down">下降 ' + Math.abs(delta) + "</span>";
    }

    return '<span class="text-flat">持平</span>';
  }

  function renderStatusBadge(status) {
    if (status === "新增") {
      return '<span class="badge status-add">新增</span>';
    }

    if (status === "移出") {
      return '<span class="badge status-remove">移出</span>';
    }

    if (status === "过滤") {
      return '<span class="badge status-filter">过滤</span>';
    }

    return '<span class="badge status-keep">持有</span>';
  }

  function renderActionBadge(status) {
    if (status === "新增") {
      return '<span class="badge badge-add">加入</span>';
    }

    if (status === "移出") {
      return '<span class="badge badge-remove">移出</span>';
    }

    if (status === "过滤") {
      return '<span class="badge badge-filter">跳过</span>';
    }

    return '<span class="badge badge-keep">保留</span>';
  }

  function renderSummaryCard(label, value, foot) {
    return (
      '<article class="summary-card">' +
      '<span class="summary-label">' +
      escapeHtml(label) +
      "</span>" +
      '<strong class="summary-value">' +
      escapeHtml(String(value)) +
      "</strong>" +
      '<span class="summary-foot">' +
      escapeHtml(foot) +
      "</span>" +
      "</article>"
    );
  }

  function renderReasonText(reason) {
    if (!reason) {
      return '<span class="muted-text">-</span>';
    }

    return escapeHtml(reason);
  }

  function renderRowClass(row) {
    return row && row.isFiltered ? ' class="row-muted"' : "";
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  initialize();
})();

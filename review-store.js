(() => {
  "use strict";

  function open() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open("OuenkaPublicationReview", 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore("drafts", { keyPath: "key" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  async function run(mode, operation) {
    const db = await open();
    try {
      return await new Promise((resolve, reject) => {
        const transaction = db.transaction("drafts", mode);
        const request = operation(transaction.objectStore("drafts"));
        transaction.oncomplete = () => resolve(request.result);
        transaction.onabort = () => reject(transaction.error || request.error);
      });
    } finally {
      db.close();
    }
  }

  async function encode(draft) {
    // Read file-picker objects before opening the transaction. IndexedDB only
    // receives the bytes, so it does not need access to the original files.
    const files = {};
    for (const [name, file] of Object.entries(draft.files || {})) {
      if (!file) continue;
      try {
        files[name] = { bytes: await file.arrayBuffer(), type: file.type };
      } catch (error) {
        throw new Error(name + " を読み込めませんでした。ファイルを選び直してください。", { cause: error });
      }
    }
    return { ...draft, files };
  }

  function decode(draft) {
    for (const [name, file] of Object.entries(draft.files || {})) {
      // Drafts saved by older versions already contain Blob or File objects.
      if (file?.bytes instanceof ArrayBuffer) {
        draft.files[name] = new Blob([file.bytes], { type: file.type });
      }
    }
    return draft;
  }

  async function all() {
    return (await run("readonly", store => store.getAll())).map(decode);
  }

  async function attachGarageBand(key, file) {
    const bytes = await file.arrayBuffer();
    if (!bytes.byteLength) throw new Error("空のZIPは添付できません。");
    const db = await open();
    try {
      const updated = await new Promise((resolve, reject) => {
        const tx = db.transaction("drafts", "readwrite"), store = tx.objectStore("drafts");
        const request = store.get(key);
        let result, failure;
        request.onsuccess = () => {
          const draft = request.result;
          if (!draft) { failure = new Error("未公開曲が見つかりません。画面を更新してください。"); tx.abort(); return; }
          result = {...draft, files:{...draft.files, "garageband.zip":{bytes,type:file.type||"application/zip"}},
            meta:{...draft.meta,garageband_filename:"garageband.zip"}, garagebandSourceName:file.name,
            zipNumberAssigned:!!(draft.zipNumberAssigned || draft.zipReady), zipReady:false};
          delete result.zipBatch;
          store.put(result);
        };
        tx.oncomplete = () => resolve(result);
        tx.onabort = () => reject(failure || tx.error || new Error("ZIPを保存できませんでした。"));
      });
      return decode(updated);
    } finally { db.close(); }
  }

  window.OuenkaReview = {
    all,
    attachGarageBand,
    put: async draft => {
      const encoded = await encode(draft);
      return run("readwrite", store => store.put(encoded));
    },
    putAll: async drafts => {
      const encoded = [];
      for(const draft of drafts) encoded.push(await encode(draft));
      if(!encoded.length) return;
      return run("readwrite", store => {
        let request;
        for(const draft of encoded) request = store.put(draft);
        return request;
      });
    },
    count: () => run("readonly", store => store.count()),
    remove: key => run("readwrite", store => store.delete(key))
  };
})();

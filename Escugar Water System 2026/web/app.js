async function start() {

    // ==========================================
    // 1. APPLICATION CONFIGURATION
    // ==========================================

    const app = document.querySelector("#app");

    let page = location.pathname
        .split("/")
        .pop()
        .split(".")[0];

    let db;

    if (!page || page === "index") {
        page = "login";
    }

    const params = new URLSearchParams(location.search);

    const id = params.get("id");

    const go = url => location.replace(url + ".html");

    const today = new Date().toLocaleDateString("sv-SE", {
        timeZone: "Asia/Manila"
    });

    const month = today.slice(0, 7);


    // ==========================================
    // 2. UTILITY FUNCTIONS
    // ==========================================

    const esc = value => String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");


    const pesos = amount => Number(amount).toLocaleString(
        "en-PH",
        {
            style: "currency",
            currency: "PHP"
        }
    );


    // Input field generator :DDDDDD

    const field = (
        label,
        name,
        value = "",
        type = "text",
        attr = "required"
    ) => `

        <label>
            ${label}

            <input
                type="${type}"
                name="${name}"
                value="${esc(value)}"
                ${attr}
            >
        </label>

    `;


    // Dropdown generator

    const select = (
        label,
        name,
        options,
        value
    ) => `

        <label>

            ${label}

            <select name="${name}" required>

                ${options.map(([v, l]) => `

                    <option
                        value="${esc(v)}"
                        ${value === v ? "selected" : ""}
                    >
                        ${esc(l)}
                    </option>

                `).join("")}

            </select>

        </label>

    `;


    // Table generator

    const table = (titles, rows) => `

        <table>

            <thead>

                <tr>

                    ${titles.split("|").map(title => `

                        <th>${title}</th>

                    `).join("")}

                </tr>

            </thead>

            <tbody>

                ${rows.map(row => `

                    <tr>

                        ${row.map(value => `

                            <td>${value}</td>

                        `).join("")}

                    </tr>

                `).join("") || `

                    <tr>
                        <td colspan="9">
                            No matching records.
                        </td>
                    </tr>

                `}

            </tbody>

        </table>

    `;


    // ==========================================
    // 3. FORM HANDLING
    // ==========================================

    function bind(fn) {

        const form = document.querySelector("form");

        form.onsubmit = async event => {

            event.preventDefault();

            const button = form.querySelector("button");

            button.disabled = true;

            try {

                const formData = Object.fromEntries(
                    new FormData(form)
                );

                await fn(formData);

            } catch (error) {

                document.querySelector("#error").textContent =

                    error.code === "23505"

                        ? "A record already exists. Check the customer's history."

                        : error.message;

                button.disabled = false;

            }
        };
    }


    // Supabase response handler

    const unwrap = async promise => {

        const { data, error } = await promise;

        if (error) {
            throw error;
        }

        return data;
    };


    // ==========================================
    // 4. SUPABASE CONNECTION
    // ==========================================

    const configured =

        typeof projectURL === "string" &&

        typeof publishableKey === "string" &&

        projectURL.startsWith("https://") &&

        publishableKey.startsWith("sb_publishable_");


    // Admin login interface

    function loginPage(submit, notice = "") {

    const login = app.querySelector(".login-page");
    const loginNotice = login.querySelector("#login-notice");

    loginNotice.textContent = notice;
    loginNotice.hidden = !notice;

    bind(submit);
    login.hidden = false;
    }


    // Supabase not set up yet: show login only

    if (!configured) {

        if (page !== "login") {
            return go("login");
        }

        return loginPage(

            async () => {

                throw Error(
                    "Supabase is not set up yet. Add your project URL and publishable key in config.js."
                );

            },

            "Supabase is not connected yet. Sign in will work once config.js is set up."

        );

    }

    const { createClient } = await import(
        "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm"
    );

    db = createClient(
        projectURL,
        publishableKey
    );


    // ==========================================
    // 5. AUTHENTICATION
    // ==========================================

    const signed = (await unwrap(db.auth.getSession())).session;


        if (!signed) {

        if (page !== "login") {
            return go("login");
        }

        return loginPage(async data => {

            const { error } = await db.auth.signInWithPassword(data);

            if (error?.code === "invalid_credentials") {
                throw new Error("Incorrect email or password. Please try again.");
            }

            if (error) {
                throw error;
            }

            go("dashboard");

        });
    }


    // Check administrator access

    const admin = await unwrap(

        db.from("water_admins")
            .select("user_id")
            .eq("user_id", signed.user.id)

    );

    if (!admin.length) {

        await db.auth.signOut({
            scope: "local"
        });

        throw Error(
            "This account needs administrator access."
        );

    }


    // ==========================================
    // 6. DATABASE CACHE
    // ==========================================

    const data = {};


    // ==========================================
    // 7. LOAD DATABASE RECORDS
    // ==========================================

    async function load(name) {

        data[name] = [];

        let i = 0;

        while (true) {

            const rows = await unwrap(

                db.from(name)
                    .select("*")
                    .order("id")
                    .range(i, i + 499)

            );

            if (!rows.length) {
                break;
            }

            data[name].push(...rows);

            i += rows.length;

        }

        return data[name] || [];
    }


    const [customers, bills, payments] = await Promise.all([

        "customers",
        "billing_records",
        "payments"

    ].map(load));


    // Sort customers alphabetically

    customers.sort((a, b) =>
        a.full_name.localeCompare(b.full_name)
    );


    // Sort billing records by latest month

    bills.sort((a, b) =>

        b.billing_month.localeCompare(a.billing_month) ||

        b.reading_date.localeCompare(a.reading_date)

    );


    // Find customer associated with a bill

    const customer = bill => customers.find(

        c => c.id === bill.customer_id

    );


    // Check whether a bill has been paid

    const paid = bill => payments.find(

        payment => payment.billing_id === bill.id

    ); 

        function earlierUnpaidBills(customerId, billingMonth) {
        return bills.filter(bill =>
            bill.customer_id === customerId &&
            bill.billing_month < billingMonth &&
            !paid(bill)
        );
    }


    const billStatus = bill => {
        if (paid(bill)) {
            return "Paid";
        }
        return bill.due_date && bill.due_date < today ? "Overdue" : "Unpaid";
    }; 

    const isDisconnected = bill =>
    bill.is_disconnected === true;

    const displayBillStatus = bill =>
    isDisconnected(bill)
        ? "Disconnected"
        : billStatus(bill);

    

    function suggestedDueDate(noticeDate) {
        const date = new Date(noticeDate + "T00:00:00Z");
        date.setUTCDate(date.getUTCDate() + 10);
        const weekday = date.getUTCDay();
        if (weekday === 6) {
            date.setUTCDate(date.getUTCDate() + 2);
        }
        if (weekday === 0) {
            date.setUTCDate(date.getUTCDate() + 1);
        }
        return date.toISOString().slice(0, 10);
    }

        function bindDueDateFields() {
        const notice = view.querySelector('[name="notice_received_date"]');
        const due = view.querySelector('[name="due_date"]');

        notice.required = false;

        notice.addEventListener("change", () => {
            due.min = notice.value;
            if (notice.value) {
                due.value = suggestedDueDate(notice.value);
            }
        });

        due.min = notice.value;
    }

    // ==========================================
    // 8. SAVE AND UPDATE RECORDS
    // ==========================================

        async function save(name, row, edit) {
        if (name === "billing_records") {
            const existingBill = edit
                ? bills.find(bill => bill.id === edit)
                : null;

            const billingMonth = row.billing_month ?? existingBill?.billing_month;
            const readingDate = row.reading_date ?? existingBill?.reading_date;

                if (!billingMonth || !readingDate) {
                throw new Error("Billing month and reading date are both required.");
            }
        }

        const query = edit
            ? db.from(name)
                .update(row)
                .eq("id", edit)
            : db.from(name)
                .insert(row);

        await unwrap(query.select("id").single());
    }


    // ==========================================
    // 9. NAVIGATION BAR
    // ==========================================

    const nav = [

        "dashboard",
        "customers",
        "billing",
        "history",
        "changes",
        "payments"

    ];


    app.innerHTML = `

        <header>

            <strong>
                Escugar Water System
            </strong>

            <nav>

                ${nav.map(n => `

                    <a
                        class="${page === n ? "active" : ""}"
                        href="${n}.html"
                    >

                        ${n[0].toUpperCase() + n.slice(1)}

                    </a>

                `).join("")}

            </nav>

            <a href="login.html" id="exit">
                Sign Out
            </a>

        </header>

        <main>

            <aside>

                Water Billing • Admin

            </aside>

            <div id="view"></div>

            <p id="error" role="alert"></p>

        </main>

    `;


    // ==========================================
    // 10. LOGOUT
    // ==========================================

    document.querySelector("#exit").onclick = async event => {

        event.preventDefault();

        await db.auth.signOut({
            scope: "local"
        });

        go("login");

    };


    const view = document.querySelector("#view");


    // ==========================================
    // 11. BILLING TABLE
    // ==========================================

    const billTable = list => table(

               `${page === "history" ? "Account Number|" : ""}Customer|Month|Previous Reading (m³)|Present Reading (m³)|Total Bill|Due Date|Status|Actions`,

        list.map(b => [

                ...(page === "history"
                ? [esc(customer(b)?.account_number || "—")]
                : []),

            `
                <a href="customers.html?id=${b.customer_id}">

                ${esc(customer(b).full_name)}

                </a>

                <br>

                <small>

                    ${esc(customer(b).address)}

                </small>
            `,

            b.billing_month.slice(0, 7),

              esc(b.previous_meter_reading ?? "—"),

           `
                <a href="billing.html?reading=${b.id}">

                    ${esc(b.meter_reading)} ✎

                </a>
           `,

            paid(b)

                ? pesos(b.total_bill)

                : `
                    <a href="billing.html?edit=${b.id}">

                        ${pesos(b.total_bill)} ✎

                    </a>
                `,

            esc(b.due_date || "—"),

            `<span class="${displayBillStatus(b).toLowerCase()}">
          ${displayBillStatus(b)}
           </span>
        ${isDisconnected(b)
             ? `<br><small>${billStatus(b)}</small>`
             : ""
}`,

            `
                <a href="billing.html?reading=${b.id}">
                    Edit Reading
                </a>

                ·

                <a href="billing.html?edit=${b.id}">
                    Edit Bill
                </a>

                ·

                <a href="customers.html?id=${b.customer_id}">
                    Edit Customer
                </a>

                ·

                ${paid(b)

                    ? `

                        <a href="receipt.html?id=${b.id}">
                            Receipt
                        </a>

                        ·

                        <a href="payments.html?id=${b.id}">
                            Edit Payment
                        </a>

                    `

                    : `

                        <a href="payments.html?id=${b.id}">
                            Record Payment
                        </a>

                    `
                }
            `

        ])
    );


    // Customer dropdown options :>>

        const choices = customers.map(c => [
        c.id,
        `${c.account_number || "Account number missing"} — ${c.full_name}`
    ]);


    // ==========================================
    // 12. DASHBOARD
    // ==========================================

    if (page === "dashboard") {

        const current = bills.filter(

            b => b.billing_month.startsWith(month)

        );

        const count = current.filter(paid).length;


        view.innerHTML = `

            <div class="bar">

                <h1>Overview</h1>

                <a class="btn" href="billing.html">
                    + New Bill
                </a>

            </div>

            <h2>
                ${month} • Monthly Summary
            </h2>

            <div class="grid">

                ${[

                    ["Customers", customers.length],

                    ["Paid Bills", count],

                    ["Unpaid Bills", current.length - count],
                    ["Overdue Bills", current.filter(b => billStatus(b) === "Overdue").length]

                ].map(([label, value]) => `

                    <article>

                        ${label}

                        <b>${value}</b>

                    </article>

                `).join("")}

            </div>

            <section>

                <div class="bar">

                    <h2>Latest Billing Records</h2>

                    <a href="history.html">
                        View All →
                    </a>

                </div>

                ${billTable(bills.slice(0, 8))}

            </section>

        `;
    }


    // ==========================================
    // 13. CUSTOMER MANAGEMENT
    // ==========================================

    if (page === "customers") {

        const c = customers.find(

            customer => customer.id === id

        ) || {};


        if (id && !c.id) {

            throw Error("Customer unavailable.");

        }


        view.innerHTML = `

            <h1>Customers</h1>

            <section>

                <h2>

                    ${id ? "Edit Customer" : "Add Customer"}

                </h2>

                <form> 
                        ${field(
                        "Account Number",
                        "account_number",
                        c.account_number ?? "",
                        "text",
                        'required placeholder="00012"'
                    )}

                    ${field(
                        "Full Name",
                        "full_name",
                        c.full_name
                    )}

                    ${field(
                       "Address Remarks",
                       "address",
                        c.address,
                         "text",
                     'placeholder="Enter location, landmark, or remarks"'
                    )}

                    ${field(
                        "Contact Number",
                        "contact_number",
                        c.contact_number,
                        "tel",
                        ""
                    )}

                    ${select(

                        "Status",

                        "status",

                        [
                           ["Active", "Active"],
                           ["Inactive", "Inactive"],
                           ["Disconnected", "Disconnected"]
                        ],

                        c.status

                    )}

                    <button type="submit">

                        ${id ? "Save Changes" : "Save Customer"}

                    </button>

                    ${id

                        ? `
                            <a href="customers.html">
                                Cancel
                            </a>
                        `

                        : ""

                    }

                </form>

            </section>

            <section>

                <div class="bar">

                    <h2>Customer Directory</h2>

                    <input
                        type="search"
                        placeholder="Search name or address remarks"
                        aria-label="Search customers"
                    >

                </div>

                <div id="rows"></div>

            </section>

        `;


        const search = document.querySelector(
            '[type="search"]'
        );


           search.oninput = () => {

            const query = search.value.trim().toLowerCase();

            const filtered = customers.filter(c =>
                `${c.account_number || c.id} ${c.full_name} ${c.address}`
                    .toLowerCase()
                    .includes(query)
            );


            document.querySelector("#rows").innerHTML = table(

                "Account Number|Name|Address Remarks|Contact|Status|Actions",

                filtered.map(c => [

                    esc(c.account_number || c.id),

                    esc(c.full_name),

                    esc(c.address),

                    esc(c.contact_number),

                    esc(c.status),
                    `

                        <a href="customers.html?id=${c.id}">
                            Edit Customer
                        </a>

                        ·

                        <a href="history.html?id=${c.id}">
                            History
                        </a>

                        ·

                        <a href="changes.html?id=${c.id}">
                            Changes
                        </a>

                        ·

                        <a href="billing.html?id=${c.id}">
                            New Bill
                        </a>

                    `

                ])

            );
        };


        search.oninput();


        bind(async row => {

            const accountNumber = row.account_number.trim().toUpperCase();

            if (!/^(ACCT-)?[0-9]{5}$/.test(accountNumber)) {
                throw new Error("Enter exactly five digits, such as 00012.");
            }

            row.account_number = accountNumber.startsWith("ACCT-")
                ? accountNumber
                : "ACCT-" + accountNumber;

            row.full_name = row.full_name.trim();

            row.address = row.address.trim();


           if (!row.full_name) {

               throw Error(
            "Enter a valid customer name."
        );

}


            await save(
                "customers",
                row,
                id
            );


            if (id) {

                location.href =
                    "history.html?id=" +
                    id +
                    "&saved=1";

            } else {

                go("customers");

            }

        });
    }


    // ==========================================
    // 14. EDIT WATER METER READING
    // ==========================================

    if (page === "billing" && params.has("reading")) {

        const bill = bills.find(

            item => item.id === params.get("reading")

        );


        if (!bill) {

            throw Error("Billing record unavailable.");

        }


        const back =
            "history.html?id=" + bill.customer_id;


        view.innerHTML = `

            <h1>Edit Water Meter Reading</h1>

            <section>

                <h2>

                    ${esc(customer(bill).full_name)}

                </h2>

                <p>

                    Address:
                    ${esc(customer(bill).address)}

                </p>

                <p>

                    Billing Month:
                    ${bill.billing_month.slice(0, 7)}

                </p>

                <p>

                    Previous Reading:
                    ${esc(bill.meter_reading)} m³

                </p>

                <p>

                    Total Bill:
                    ${pesos(bill.total_bill)}

                </p>

                <p>

                    Payment Status:
                    ${billStatus(bill)}

                </p>

                <form>

                    ${field(

                        "Updated Meter Reading (m³)",

                        "meter_reading",

                        bill.meter_reading,

                        "number",

                        'required min="0" step="0.001"'

                    )}

                    ${field(

                        "Reading Date",

                        "reading_date",

                        bill.reading_date,

                        "date"

                    )}

                    <button type="submit">
                        Save Changes
                    </button>

                    <a href="${back}">
                        Cancel
                    </a>

                </form>

                <p>

                    Updating the meter reading will leave
                    the total bill unchanged.

                </p>

            </section>

        `;


        return bind(async row => {

            const patch = {};


            // Check whether the reading changed

            if (
                Number(row.meter_reading) !==
                Number(bill.meter_reading)
            ) {

                patch.meter_reading = row.meter_reading;

            }


            // Check whether the reading date changed

            if (row.reading_date !== bill.reading_date) {

                patch.reading_date = row.reading_date;

            }


            if (!Object.keys(patch).length) {

                throw Error(
                    "Please change the meter reading or reading date."
                );

            }


            await save(

                "billing_records",

                patch,

                bill.id

            );


            location.href = back + "&saved=1";

        });
    }


    // ==========================================
    // 15. EDIT EXISTING BILL
    // ==========================================

    if (page === "billing" && params.has("edit")) {

        const b = bills.find(

            bill => bill.id === params.get("edit")

        );


        if (!b) {

            throw Error("Bill unavailable.");

        }


        const locked = paid(b);


        view.innerHTML = `

            <h1>Edit Billing Record</h1>

            <section>

                <div class="bar">

                    <h2>

                        ${esc(customer(b).full_name)}

                    </h2>

                    <a href="customers.html?id=${b.customer_id}">
                        Edit Customer
                    </a>

                </div>

                <p>

                    ${esc(customer(b).address)}

                </p>

                <form>

                    ${field(

                        "Total Bill (₱)",

                        "total_bill",

                        b.total_bill,

                        "number",

                        'required min="0.01" step="0.01" ' +
                        (locked ? "readonly" : "")

                    )}


                        ${!locked && b.previous_meter_reading != null
                        ? field(
                            "Previous Meter Reading (m³)",
                            "previous_meter_reading",
                            b.previous_meter_reading,
                            "number",
                            'required min="0" step="0.001"'
                        )
                        : `<label>
                            Previous Meter Reading (m³)
                            <input type="text" value="${esc(b.previous_meter_reading ?? "—")}" readonly>
                        </label>`
                    }

                    ${field(

                        "Present Meter Reading (m³)",
                        "meter_reading",

                        b.meter_reading,

                        "number",

                        'required min="0" step="0.001"'

                    )}
                    

                    ${field(

                        "Billing Month",

                        "billing_month",

                        b.billing_month.slice(0, 7),

                        "month"

                    )}

                    ${field(

                        "Reading Date",

                        "reading_date",

                        b.reading_date,

                        "date"

                    )}

                    ${field(
                        "Notice Received Date",
                        "notice_received_date",
                        b.notice_received_date || "",
                        "date",
                        ""
                    )}

                    ${field(
                        "Due Date",
                        "due_date",
                        b.due_date || "",
                        "date",
                        ""
                    )}

                    <small>
                        Due date defaults to 10 days after receipt, adjusted for weekends.
                        Set the actual due date for holidays or a different provider deadline.
                    </small> 

                    ${select(
                      "Disconnection Status",
                      "is_disconnected",
               [
                    ["false", "Not Disconnected"],
                  ["true", "Disconnected"]
               ],
               String(b.is_disconnected === true)
)}

                    ${field(

                        "Remarks",

                        "remarks",

                        b.remarks,

                        "text",

                        ""

                    )}

                    <button type="submit">
                        Save Changes
                    </button>

                    <a href="history.html?id=${b.customer_id}">
                        Cancel
                    </a>

                </form>

                <p>

                    ${locked

                        ? "The total bill is locked because payment has been recorded."

                        : "Enter the corrected bill amount manually."

                    }

                </p>

            </section>

        `;


        bindDueDateFields();

        return bind(async row => {

            row.is_disconnected =
            row.is_disconnected === "true";

            row.billing_month += "-01";


            const duplicate = bills.some(record =>

                record.id !== b.id &&

                record.customer_id === b.customer_id &&

                record.billing_month === row.billing_month

            );


            if (duplicate) {

                throw Error(
                    "A bill already exists for this month."
                );

            }


            // Protect paid amounts

            if (locked) {

                delete row.total_bill;

            }


            // Save only fields that actually changed

            const patch = {};

            for (const [name, value] of Object.entries(row)) {

                    const numeric = [
                    "previous_meter_reading",
                    "meter_reading",
                    "total_bill"
                ].includes(name);

                const changed = numeric

                    ? Number(value) !== Number(b[name])

                    : String(value) !== String(b[name] ?? "");


                if (changed) {

                    const isDueDateField = ["notice_received_date", "due_date"].includes(name);
                    patch[name] = isDueDateField && !value ? null : value;

                }
            }


            if (!Object.keys(patch).length) {

                throw Error("No changes were made.");

            }


            await save(

                "billing_records",

                patch,

                b.id

            );


            location.href =
                "history.html?id=" +
                b.customer_id +
                "&saved=1";

        });
    }


    // ==========================================
    // 16. CREATE NEW BILL
    // ==========================================

    if (page === "billing") {

        const active = choices.filter(([value]) =>

            customers.some(c =>

                c.id === value &&

                c.status === "Active"

            )

        );


        view.innerHTML = `

            <h1>New Bill</h1>

            <section>

                ${active.length

                    ? `

                        <form>

                            ${select(

                                "Customer",

                                "customer_id",

                                [
                                    ["", "Select a Customer"],
                                    ...active
                                ],

                                id

                            )}

                            ${field(

                                "Billing Month",

                                "billing_month",

                                month,

                                "month"

                            )}

                            ${field(

                                "Reading Date",

                                "reading_date",

                                today,

                                "date"

                            )}

                            ${field(

                                "Previous Meter Reading (m³)",

                                "previous_meter_reading",

                                "",

                                "number",

                                'required min="0" step="0.001"'

                            )}

                             ${field(
                                "Present Meter Reading (m³)",
                                "meter_reading",
                                "",
                                "number",
                                'required min="0" step="0.001"'
                             )}

                            

                            <label>
                            Billable Usage (m³)
                            <input id="billUsage" type="text" value="—" readonly>
                            </label>

                            ${field("Bill Amount (₱)", "total_bill", "", "number", "readonly")}

                            <label>
                            Total Amount of Payment
                            <input type="text" value="${pesos(0)}" readonly>
                            </label>


                            <label>
                            Balance (₱)
                           <input id="billBalance" type="text" value="—" readonly>
                           </label> 


                            <label>
                            Previous Balance (₱)
                            <input id="previousBillBalance" type="text" value="—" readonly>
                            </label>

                            <label>
                                Total Due (₱)
                                <input id="totalBillDue" type="text" value="—" readonly>
                            </label>



                           <p id="billCalculationNotice" role="status"></p>

                            ${field(
                                "Notice Received Date",
                                "notice_received_date",
                                "",
                                "date"
                            )}

                            ${field(
                                "Due Date",
                                "due_date",
                                "",
                                "date"
                            )}

                            <small>
                                Due date defaults to 10 days after receipt, adjusted for weekends.
                                Set the actual due date for holidays or a different provider deadline.
                            </small>

                            ${field(

                                "Remarks",

                                "remarks",

                                "",

                                "text",

                                ""

                            )}

                            <button type="submit">
                                Save Unpaid Bill
                            </button>

                        </form>

                        <p>

                            Enter the meter reading and total
                            bill manually.

                        </p>

                    `

                    : `

                        <a href="customers.html">

                            Add an active customer first →

                        </a>

                    `

                }

            </section>

        `;


        if (active.length) {

            bindDueDateFields();

            const form = view.querySelector("form");
            const customerInput = form.elements.customer_id;
            const monthInput = form.elements.billing_month;
            const dateInput = form.elements.reading_date;
            const previousInput = form.elements.previous_meter_reading;
            const currentInput = form.elements.meter_reading;
            const amountInput = form.elements.total_bill;
            const usageOutput = form.querySelector("#billUsage");
            const balanceOutput = form.querySelector("#billBalance");
            const previousBalanceOutput = form.querySelector("#previousBillBalance");
            const totalDueOutput = form.querySelector("#totalBillDue");
            const notice = form.querySelector("#billCalculationNotice");

            const ratesInCentavos = [
                [10, 0], [20, 2365], [30, 2545], [40, 2780], [50, 3065],
                [60, 3410], [70, 3682], [100, 3800], [140, 4000],
                [Infinity, 4300]
            ];

            function calculateBill() {
                if (!previousInput.value || !currentInput.value ||
                    !previousInput.validity.valid || !currentInput.validity.valid) {
                    throw new Error("Enter valid previous and present meter readings.");
                }

                const previous = Math.round(previousInput.valueAsNumber * 1000);
                const current = Math.round(currentInput.valueAsNumber * 1000);

                if (current < previous) {
                    throw new Error("Present reading cannot be lower than the previous reading.");
                }

                const used = Math.round((current - previous) / 1000);

                if (used === 0) {
                    throw new Error("Zero billable usage needs review before saving.");
                }

                const [, rate] = ratesInCentavos.find(([limit]) => used <= limit);
                const amount = (22500 + Math.max(used - 10, 0) * rate) / 100;

                return { used, amount };
            }

            function updatePreview() {
                amountInput.value = "";
                usageOutput.value = "—";
                balanceOutput.value = "—";
                notice.textContent = ""; 

                const customerId = customerInput.value;
                const billingMonth = monthInput.value + "-01";

                const previousBalanceCents = bills
                    .filter(bill =>
                        bill.customer_id === customerId &&
                        bill.billing_month < billingMonth &&
                        !paid(bill)
                    )
                    .reduce((sum, bill) =>
                        sum + Math.round(Number(bill.total_bill) * 100), 0
                    );

                previousBalanceOutput.value = customerId && monthInput.value
                    ? pesos(previousBalanceCents / 100)
                    : "—";

                totalDueOutput.value = "—";


                if (!previousInput.value || !currentInput.value) return;

                try {
                    const { used, amount } = calculateBill();
                    amountInput.value = amount.toFixed(2);
                    usageOutput.value = used + " m³";
                    balanceOutput.value = pesos(amount);
                    totalDueOutput.value = pesos(
                    (previousBalanceCents + Math.round(amount * 100)) / 100
                    );
                } catch (error) {
                    notice.textContent = error.message;
                }
            }

            function loadPreviousReading() {
                const billingMonth = monthInput.value + "-01";
                const latest = bills
                    .filter(bill =>
                        bill.customer_id === customerInput.value &&
                        bill.billing_month < billingMonth &&
                        bill.reading_date < dateInput.value
                    )
                    .sort((a, b) => b.reading_date.localeCompare(a.reading_date))[0];

                previousInput.value = latest?.meter_reading ?? "";
                previousInput.readOnly = Boolean(latest);
                updatePreview();
            }

            
            function fillPreviousBalance() {
                const previousBalanceCents = earlierUnpaidBills(
                    customerInput.value,
                    monthInput.value + "-01"
                ).reduce((sum, bill) =>
                    sum + Math.round(Number(bill.total_bill) * 100), 0
                );

                previousBalanceOutput.value = (previousBalanceCents / 100).toFixed(2);
            }

            for (const input of [customerInput, monthInput, dateInput]) {
                input.addEventListener("change", () => {
                    if (input !== dateInput) fillPreviousBalance();
                    loadPreviousReading();
                });
            }

            previousInput.addEventListener("input", updatePreview);
            currentInput.addEventListener("input", updatePreview); 

            fillPreviousBalance();
            loadPreviousReading(); 



            bind(async row => {

                const { amount } = calculateBill();
                row.total_bill = amount.toFixed(2);
                row.billing_month += "-01"; 

                                row.notice_received_date = row.notice_received_date || null;
                


                const duplicate = bills.some(b =>

                    b.customer_id === row.customer_id &&

                    b.billing_month === row.billing_month

                );


                if (duplicate) {

                    throw Error(
                        "This customer already has a bill for that month."
                    );

                }


                await save(

                    "billing_records",

                    row

                );


                location.href =
                    "history.html?id=" +
                    row.customer_id;

            });
        }
    }


    // ==========================================
    // 17. BILLING HISTORY AND OUTSTANDING BILLS
    // ==========================================

    if (

        page === "history" ||

        (page === "payments" && !id)

    ) {

        const history = page === "history";


        view.innerHTML = `

            ${params.has("saved")

                ? `

                    <p role="status">

                        Changes saved successfully.

                        <a href="changes.html?id=${encodeURIComponent(id || "")}">

                            View Changes →

                        </a>

                    </p>

                `

                : ""

            }

            <h1>

                ${history ? "Billing History" : "Outstanding Bills"}

            </h1>

            <section>

                <div class="bar">

                        <div class="billing-filters">

                            ${history ? `
                            <label>
                                Search Customer
                                <input
                                    id="billHistorySearch"
                                    type="search"
                                    placeholder="Account, name, address remarks, or contact"
                                >
                            </label>
                        ` : ""}

                        ${select(
                            "Customer",
                            "filter",
                            [["", "All Customers"], ...choices],
                            id
                        )}

                        ${history ? select(
                            "Bill Status",
                            "bill_status_filter",
                            [
                               ["", "All Statuses"],
                               ["Unpaid", "Unpaid"],
                               ["Paid", "Paid"],
                               ["Overdue", "Overdue"],
                               ["Disconnected", "Disconnected"]
                            ],
                            ""
                        ) : ""}
                    </div>

                    <a
                        class="btn"
                        id="newBill"
                        href="billing.html"
                    >
                        + New Bill
                    </a>
                </div>
                            
                       ${history ? `
                    <div class="bar bill-report-controls">
                        <label>
                            Report Period
                            <select id="billReportPeriod">
                                <option value="daily">Daily</option>
                                <option value="weekly">Weekly</option>
                                <option value="monthly">Monthly</option>
                                <option value="yearly">Yearly</option>
                            </select>
                        </label>

                        <label>
                            Reading Date
                            <input id="billReportDate" type="date" value="${today}" required>
                        </label>

                        <button id="printBillHistory" type="button">
                            Print / Save PDF
                        </button>
                    </div>
                ` : ""}

                ${history ? '<p id="accountBalanceSummary" role="status" hidden></p>' : ""}

                <div id="rows"></div>

            </section>

        `;


        const filter = document.querySelector(
            'select[name="filter"]'
        );

            const statusFilter = document.querySelector(
            'select[name="bill_status_filter"]'
        );

                const historySearch = view.querySelector("#billHistorySearch");

        const normalizeSearch = value => String(value ?? "")
            .toLowerCase()
            .replace(/[^\p{L}\p{N}]/gu, "");

        function matchesHistorySearch(bill) {
            const terms = (historySearch?.value ?? "")
                .trim()
                .split(/\s+/)
                .map(normalizeSearch)
                .filter(Boolean);

            if (!terms.length) return true;

            const person = customer(bill);
            if (!person) return false;

            const fields = [
                person.account_number,
                person.full_name,
                person.address,
                person.contact_number
            ].map(normalizeSearch);

            return terms.every(term =>
                fields.some(field => field.includes(term))
            );
        }


        filter.onchange = () => {

                const filteredBills = bills.filter(b =>
                matchesHistorySearch(b) &&
                (!filter.value || b.customer_id === filter.value) &&
                (history || !paid(b)) &&
                (
                  !statusFilter?.value ||
            (
                statusFilter.value === "Disconnected"
                   ? isDisconnected(b)
                   : billStatus(b) === statusFilter.value
       )
    )
                
            );
            


            document.querySelector("#rows").innerHTML =

                billTable(filteredBills);

                const accountSummary = view.querySelector("#accountBalanceSummary");

            if (accountSummary) {
                const customerId = filter.value;
                const outstandingCents = bills
                    .filter(bill => bill.customer_id === customerId && !paid(bill))
                    .reduce((sum, bill) =>
                        sum + Math.round(Number(bill.total_bill) * 100), 0
                    );

                accountSummary.hidden = !customerId;
                accountSummary.textContent =
                    `Outstanding Balance: ${pesos(outstandingCents / 100)}`;
            }


            document.querySelector("#newBill").href =

                filter.value

                    ? "billing.html?id=" +
                      encodeURIComponent(filter.value)

                    : "billing.html";

        };

        statusFilter?.addEventListener("change", filter.onchange);

        historySearch?.addEventListener("input", filter.onchange);



        filter.onchange();

            if (history) {
            const reportDate = view.querySelector("#billReportDate");
            const reportPeriod = view.querySelector("#billReportPeriod");
            const printButton = view.querySelector("#printBillHistory");

            printButton.addEventListener("click", () => {
                if (!reportDate.reportValidity()) return;

                const start = new Date(reportDate.value + "T00:00:00Z");
                const end = new Date(start);

                if (reportPeriod.value === "weekly") {
                    const daysSinceMonday = (start.getUTCDay() + 6) % 7;
                    start.setUTCDate(start.getUTCDate() - daysSinceMonday);
                    end.setTime(start.getTime());
                    end.setUTCDate(end.getUTCDate() + 6);
                }

                if (reportPeriod.value === "monthly") {
                    start.setUTCDate(1);
                    end.setUTCMonth(end.getUTCMonth() + 1, 0);
                } 

                    if (reportPeriod.value === "yearly") {
                    start.setUTCMonth(0, 1);
                    end.setUTCMonth(11, 31);
                }

                const from = start.toISOString().slice(0, 10);
                const to = end.toISOString().slice(0, 10);
                const status = view.querySelector('[name="bill_status_filter"]')?.value || ""; 

                                const paymentByBill = new Map(
                    payments.map(payment => [payment.billing_id, payment])
                );

                const toCents = amount => Math.round(Number(amount ?? 0) * 100);
                const reportMoney = cents => (cents / 100).toLocaleString("en-PH", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2
                });

                const selectedBills = bills
                    .filter(bill =>
                        matchesHistorySearch(bill) &&
                        bill.reading_date >= from &&
                        bill.reading_date <= to &&
                        (!filter.value || bill.customer_id === filter.value) &&
                        (
                       !status ||
                      (
                          status === "Disconnected"
                            ? isDisconnected(bill)
                                : billStatus(bill) === status
                 )
             )
                    )





                    .sort((a, b) => b.billing_month.localeCompare(a.billing_month));

                const displayedBillIds = new Set(selectedBills.map(bill => bill.id));
                const countedPriorBillIds = new Set();

                const totals = {
                    usage: 0,
                    usageCount: 0,
                    present: 0,
                    previous: 0,
                    amount: 0,
                    paid: 0
                };

                const rows = selectedBills.map((bill, index) => {
                    const person = customer(bill);
                    const payment = paymentByBill.get(bill.id);
                    const batchId = payment?.payment_batch_id;

                    const priorBills = bills.filter(older => {
                        if (
                            older.customer_id !== bill.customer_id ||
                            older.billing_month >= bill.billing_month ||
                            displayedBillIds.has(older.id) ||
                            countedPriorBillIds.has(older.id)
                        ) {
                            return false;
                        }

                        const priorPayment = paymentByBill.get(older.id);

                        return !priorPayment ||
                            (Boolean(batchId) && priorPayment.payment_batch_id === batchId);
                    });

                    let previous = 0;
                    let previousPaid = 0;

                    for (const older of priorBills) {
                        countedPriorBillIds.add(older.id);
                        previous += toCents(older.total_bill);
                        previousPaid += toCents(paymentByBill.get(older.id)?.amount_paid);
                    }

                    const present = toCents(bill.total_bill);
                    const amount = present + previous;
                    const totalPaid = toCents(payment?.amount_paid) + previousPaid;
                    const usage = bill.consumption_m3;

                    if (usage != null && usage !== "") {
                        totals.usage += Number(usage);
                        totals.usageCount++;
                    }

                    totals.present += present;
                    totals.previous += previous;
                    totals.amount += amount;
                    totals.paid += totalPaid;

                    return [
                        index + 1,
                        esc(person?.account_number || "—"),
                        esc(person?.full_name || "—"),
                        esc(bill.meter_reading ?? "—"),
                        esc(bill.previous_meter_reading ?? "—"),
                        esc(usage ?? "—"),
                       reportMoney(present),
                       reportMoney(previous),
                       reportMoney(amount),
                       esc(payment?.or_number || "—"),
                       reportMoney(totalPaid)
                    ];
                });

                const period = reportPeriod.value; 

                const periodLabel = { 
                    daily: "Daily",
                    weekly: "Weekly",
                    monthly: "Monthly",
                    yearly: "Yearly",
                }[period];



                
                const fullDate = new Intl.DateTimeFormat("en-US", {
                    dateStyle: "long",
                    timeZone: "UTC"
                });

                const monthAndYear = new Intl.DateTimeFormat("en-US", {
                    month: "long",
                    year: "numeric",
                    timeZone: "UTC"
                });

                let dateLabel = fullDate.format(start);

                if (period === "yearly") {
                    dateLabel = String(start.getUTCFullYear());
                } else if (period === "monthly") {
                    dateLabel = monthAndYear.format(start);
                } else if (from !== to) {
                    dateLabel = `${fullDate.format(start)} to ${fullDate.format(end)}`;
                }

                const report = document.createElement("div");
                report.id = "billHistoryPrint";

                report.innerHTML = `
                    <div class="collection-summary-heading">
                        <p>Escugar Water System Services</p>
                        <h1>${periodLabel} Summary of Water Billing and Collections</h1>
                        <p>For ${esc(dateLabel)}</p>
                        ${status ? `<p>Bill status: ${esc(status)}</p>` : ""}
                    </div>

                    ${rows.length ? `
                        ${table(
                            "No.|Account Number|Name|Present Reading|Previous Reading|Cubic Meter|Present Amount Bill|Previous Balance|Total Amount (Prev &amp; Present)|OR Number|Total Amount Paid",
                            rows
                        )}
                        <p class="collection-summary-note">All amounts are in Philippine pesos (₱).</p>
                    ` : "<p>No bills match this period and filters.</p>"}
                `;

                const reportTable = report.querySelector("table");

                if (reportTable) {
                    reportTable.classList.add("collection-summary-table");
                    reportTable.createTFoot().innerHTML = `
                        <tr>
                            <th scope="row" colspan="5">TOTAL</th>
                            <td>${totals.usageCount ? totals.usage : "—"}</td>
                            <td>${reportMoney(totals.present)}</td>
                            <td>${reportMoney(totals.previous)}</td>
                         <td>${reportMoney(totals.amount)}</td>
                         <td>—</td>
                         <td>${reportMoney(totals.paid)}</td>
                        </tr>
                    `;
                }

                

                

                

                 
                document.body.append(report);
                document.body.classList.add("printing-bill-history");

                window.addEventListener("afterprint", () => {
                    document.body.classList.remove("printing-bill-history");
                    report.remove();
                }, { once: true });

                window.print();
            });
        }
    }


    // ==========================================
    // 18. EDIT HISTORY / CHANGE LOGS
    // ==========================================

    if (page === "changes") {

        const logs = await load("edit_history");


        logs.sort((a, b) =>

            b.edited_at.localeCompare(a.edited_at)

        );


        // User-friendly field names

        const fieldNames = {

            full_name: "Customer Name",

            address: "Address Remarks",

            contact_number: "Contact Number",

            status: "Customer Status",

            billing_month: "Billing Month",

            reading_date: "Reading Date",
            notice_received_date: "Notice Received Date",
            due_date: "Due Date",

            meter_reading: "Meter Reading",

            total_bill: "Total Bill",

            remarks: "Remarks",
            is_disconnected: "Disconnection Status",

            payment_date: "Payment Date",

            payment_method: "Payment Method",
            or_number: "Official Receipt (OR) Number"

        };


        view.innerHTML = `

            <h1>Change History</h1>

            <section>

                <div class="bar">

                    ${select(

                        "Customer",

                        "filter",

                        [
                            ["", "All Customers"],
                            ...choices
                        ],

                        id

                    )}

                    <a href="history.html">
                        Billing History →
                    </a>

                </div>

                <p>

                    Most recent changes • Philippine Time

                </p>

                <div id="changes"></div>

            </section>

        `;


        const filter = document.querySelector(
            'select[name="filter"]'
        );


        filter.onchange = () => {

            const list = logs.filter(log =>

                !filter.value ||

                log.customer_id === filter.value

            );


            const changes = document.querySelector(
                "#changes"
            );


            if (!list.length) {

                changes.innerHTML = `

                    <p>

                        No changes recorded yet.

                    </p>

                `;

                return;
            }


            changes.innerHTML = table(

                "Date and Time|Customer|Field|Previous Value|Updated Value|Edited By",

                list.map(log => {

                    const person = customers.find(

                        c => c.id === log.customer_id

                    );


                    const formatValue = value => {

                        if (
                            value === null ||
                            value === undefined ||
                            value === ""
                        ) {

                            return "—";

                        }


                        if (log.field_name === "total_bill") {

                            return pesos(value);

                        }


                        if (log.field_name === "meter_reading") {

                            return esc(value) + " m³";

                        }

                        if (log.field_name === "is_disconnected") {
                        return String(value) === "true"
                       ? "Disconnected"
                       : "Not Disconnected";
   }


                        return esc(value);

                    };


                    return [

                        new Date(
                            log.edited_at
                        ).toLocaleString("en-PH", {

                            timeZone: "Asia/Manila"

                        }),

                        `
                            ${esc(person?.full_name)}

                            <br>

                            <small>

                                ${esc(person?.address)}

                            </small>
                        `,

                        esc(
                            fieldNames[log.field_name] ||
                            log.field_name
                        ),

                        formatValue(log.old_value),

                        formatValue(log.new_value),

                        esc(log.edited_by || "Database")

                    ];

                })

            );

        };


        filter.onchange();
    }


    // ==========================================
    // 19. PAYMENT MANAGEMENT
    // ==========================================

    if (

        page === "receipt" ||

        (page === "payments" && id)

    ) {

        const b = bills.find(

            bill => bill.id === id

        );


        if (!b) {

            throw Error("Bill unavailable.");

        }


        const c = customer(b);
        const p = paid(b);
        const amountPaid = Number(p?.amount_paid ?? 0);

        const balance = Math.max(
            0,
            Math.round(Number(b.total_bill) * 100) - Math.round(amountPaid * 100)
        ) / 100;


        const receiptEntries = page === "receipt" && p?.payment_batch_id
            ? bills
                .filter(bill => bill.customer_id === b.customer_id)
                .map(bill => ({ bill, payment: paid(bill) }))
                .filter(entry => entry.payment?.payment_batch_id === p.payment_batch_id)
                .sort((a, z) => a.bill.billing_month.localeCompare(z.bill.billing_month))
            : [];

        const isCombinedReceipt = receiptEntries.length > 1;
        const latestEntry = receiptEntries.at(-1);

        if (isCombinedReceipt && latestEntry.bill.id !== b.id) {
            location.replace("receipt.html?id=" + encodeURIComponent(latestEntry.bill.id));
            return;
        }

        const receiptTotal = isCombinedReceipt
            ? receiptEntries.reduce((sum, entry) =>
                sum + Math.round(Number(entry.payment.amount_paid) * 100), 0
            ) / 100
            : amountPaid;


            const detail = `
            <p>
                <b>${esc(c.full_name)}</b><br>
                ${esc(c.address)}
            </p>

            <p>
                Billing Month: ${b.billing_month.slice(0, 7)}<br>
                Reading Date: ${esc(b.reading_date)}<br>

                ${b.previous_meter_reading == null ? "" : `
                    Previous Meter Reading: ${esc(b.previous_meter_reading)} m³<br>
                `}

                Present Meter Reading: ${esc(b.meter_reading)} m³<br>

                ${b.consumption_m3 == null ? "" : `
                    Billable Usage: ${esc(b.consumption_m3)} m³<br>
                `}

                Due Date: ${esc(b.due_date || "—")}
            </p>

            ${isCombinedReceipt ? `
                <p>
                    <b>Bills Covered</b>
                    ${receiptEntries.map(({ bill, payment }) => {
                        const overdue = bill.due_date && bill.due_date < payment.payment_date;
                        const label = bill.id === b.id
                            ? "Current bill"
                            : overdue ? "Previous overdue bill" : "Previous bill";

                        return `
                            ${esc(bill.billing_month.slice(0, 7))} · ${label} ·
                            ${pesos(payment.amount_paid)}<br>
                            <small>${esc(payment.payment_method)} · ${esc(payment.payment_date)}</small>
                        `;
                    }).join("<br>")}
                </p>
            ` : `
                <p>
                    Bill Amount: ${pesos(b.total_bill)}<br>
                    Total Amount of Payment: ${pesos(amountPaid)}<br>
                    Balance: ${pesos(balance)}
                </p>
            `}
          
        `;


        if (page === "payments") { 

            const olderBills = p ? [] : earlierUnpaidBills(b.customer_id, b.billing_month);
            const combinedBills = [...olderBills, b];
            const combinedAmount = combinedBills.reduce((sum, bill) =>
                sum + Math.round(Number(bill.total_bill) * 100), 0
            ) / 100;

            view.innerHTML = `

                <h1>

                    ${p ? "Edit Payment" : "Record Payment"}

                </h1>

                <section>

                    ${detail}


                    <a href="billing.html?edit=${b.id}">

                        Edit Bill

                    </a>

                    ·

                    <a href="billing.html?reading=${b.id}">

                        Edit Reading

                    </a>

                    <p>

                        ${esc(b.remarks)}

                    </p>

                    <form>

                        ${select(

                            "Payment Method",

                            "payment_method",

                            [
                                "Cash",
                                "GCash",
                                "Bank transfer"
                            ].map(method => [

                                method,
                                method

                            ]),

                            p?.payment_method

                        )}

                        ${field(

                            "Payment Date",

                            "payment_date",

                            p?.payment_date || today,

                            "date",

                            'required max="' + today + '"'

                        )}

                        ${field(
                            "Official Receipt (OR) Number",
                                        "or_number",
                                  p?.or_number ?? "",
                                            "text",
                            'required autocomplete="off" placeholder="Enter OR number"'
                                     )}

                                      <small>
                                       Enter the actual OR number issued by the accountant.
                                       </small>

                            ${olderBills.length ? select(
                            "Payment Covers",
                            "payment_scope",
                            [
                                ["current", "This bill only — " + pesos(b.total_bill)],
                                ["both", "This bill + previous balance — " + pesos(combinedAmount)]
                            ],
                            "current"
                        ) : ""}


                        <button type="submit">

                            ${p

                                ? "Update Payment"

                                : "Confirm Full Payment"

                            }

                        </button>

                    </form>

                </section>

            `;


            bind(async row => {

                

    row.or_number = String(row.or_number ?? "").trim();

    if (!row.or_number) {
        throw new Error(
            "Please enter the Official Receipt (OR) Number."
        );
    }

    const duplicateOR = payments.some(payment =>
        payment.or_number === row.or_number &&
        payment.id !== p?.id &&
        (
            !p?.payment_batch_id ||
            payment.payment_batch_id !== p.payment_batch_id
        )
    );

    if (duplicateOR) {
        throw new Error(
            "This OR number is already used by another payment."
        );
    }

    const payBoth = row.payment_scope === "both";

              
                delete row.payment_scope;

                if (payBoth) {
                    if (p || !olderBills.length) {
                        throw new Error("Refresh Billing History and check the unpaid bills.");
                    }

                    const paymentBatchId = crypto.randomUUID();

                    await unwrap(db.from("payments").insert(
                        combinedBills.map(bill => ({
                            ...row,
                            billing_id: bill.id,
                            amount_paid: bill.total_bill,
                            payment_batch_id: paymentBatchId
                        }))
                    ));

                    location.href = "receipt.html?id=" + encodeURIComponent(b.id);
                    return;
                }

                if (!p) {

                    Object.assign(row, {

                        billing_id: id,

                        amount_paid: b.total_bill

                    });

                }


                if (p?.payment_batch_id) {

    await unwrap(
        db.from("payments")
            .update({
                or_number: row.or_number,
                payment_method: row.payment_method,
                payment_date: row.payment_date
            })
            .eq("payment_batch_id", p.payment_batch_id)
    );

} else {

    await save(
        "payments",
        row,
        p?.id
    );

}


                


                location.href = "receipt.html?id=" + id;

            });

        } else {


            // ==========================================
            // 20. PAYMENT RECEIPT
            // ==========================================

            if (!p) {

                throw Error(
                    "Payment is required before printing."
                );

            }


            view.innerHTML = `

                <section class="paper">

                    <strong>

                        Escugar Water System

                    </strong>

                    <h1>Payment Receipt</h1>

                    <p>
                   <b>Official Receipt (OR) Number:</b>
                  ${esc(p.or_number || "Not yet recorded")}
                   </p>

                   

                    <p><b>Account Number:</b> ${esc(c.account_number || c.id)}</p>

                    ${detail}

                        ${isCombinedReceipt ? "" : `
                        <p>
                            Payment Method: ${esc(p.payment_method)}<br>
                            Payment Date: ${esc(p.payment_date)}
                        </p>
                    `}

                    <h2>Total Paid: ${pesos(receiptTotal)}</h2>


                    <button>

                        Print / Save PDF

                    </button>

                </section>

            `;


            document.querySelector("button").onclick = () => {

                window.print();

            };
        }
    }
}


// ==========================================
// 21. APPLICATION ERROR HANDLING
// ==========================================

start().catch(error => {

    const app = document.querySelector("#app");

    app.textContent = error.message + " ";

    const link = document.createElement("a");

    link.href = "dashboard.html";

    link.textContent = "Return to Dashboard";

    app.append(link);

});


// ==========================================
// 22. REFRESH CACHED PAGES
// ==========================================

window.addEventListener("pageshow", event => {

    if (event.persisted) {

        location.reload();

    }

});
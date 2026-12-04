#!/usr/bin/env python3
"""Turn the CSVs from Tim's Jobber API pull (trackers-refresh: API/latest/JOBS.csv, QUOTES.csv, INVOICES.csv,
REQ_FIVESTAR.csv, REQ_CAPITAL.csv; same columns as Jobber's own exports plus "Jobber id") into the JSON-lines files
scripts/jobber-load.py reads, for ONE company.

Usage: scripts/jobber-csv-to-jsonl.py COMPANY_SLUG CSV_DIR OUT_DIR

- Column names are normalised the way the app's Import page does (lower case, letters and digits only); import_jobber()
  already understands the Jobber export column names, so rows are passed through as they are.
- The combined files (JOBS / QUOTES / INVOICES) hold both companies: only rows whose "Account Name" matches the company
  are kept ("FiveSTAR" / "Capital" anywhere in the name). Requests come from REQ_<COMPANY>.csv.
- Paid invoices also produce payments.jsonl rows (one per paid invoice, keyed "invoice-<number>"), like the connector path.
"""
import csv, json, os, re, sys

FILES = {"quotes": "QUOTES.csv", "jobs": "JOBS.csv", "invoices": "INVOICES.csv"}


KEEP = set(['address', 'amount', 'amount$', 'approved', 'approveddate', 'assessmentassignedto', 'assignedto', 'billingaddress', 'billingcity', 'billingpostalcode', 'billingstreet', 'billingstreet1', 'billingzip', 'billingzipcode', 'city', 'client', 'clientemail', 'clientid', 'clientname', 'clientnumber', 'clientphone', 'closed', 'closeddate', 'companyname', 'completed', 'completedat', 'completeddate', 'contactname', 'converteddate', 'created', 'createdat', 'createddate', 'date', 'datecreated', 'datepaid', 'description', 'details', 'displayname', 'drafteddate', 'email', 'emailaddress', 'emails', 'entrydate', 'firstname', 'id', 'invoice', 'invoiceno', 'invoicenumber', 'invoices', 'invoicetotal', 'issued', 'issueddate', 'jid', 'job', 'jobnumber', 'jobtitle', 'jobtotal', 'lastname', 'leadsource', 'mainphone', 'mainphones', 'method', 'mobilephones', 'name', 'number', 'paiddate', 'paymentamount', 'paymentdate', 'paymentid', 'paymentmethod', 'paymenttype', 'phone', 'phonenumber', 'postalcode', 'property', 'propertyaddress', 'propertycity', 'propertystreet', 'propertystreet1', 'propertyzipcode', 'quote', 'quoteno', 'quotenumber', 'quotestatus', 'quotetitle', 'quotetotal', 'receiveddate', 'request', 'requestdate', 'requestdetails', 'requestid', 'requestnumber', 'salesperson', 'salespersonname', 'scheduledstart', 'sent', 'sentat', 'sentdate', 'serviceaddress', 'servicedetails', 'source', 'start', 'startat', 'startdate', 'status', 'street', 'street1', 'subject', 'subtotal', 'tags', 'title', 'total', 'total$', 'totalprice', 'transactionid', 'type', 'zip', 'zipcode'] + ["accountname", "paid", "amountpaid", "markedpaiddate", "jobberid"])


def norm(k):
    return re.sub(r"[^a-z0-9$]", "", (k or "").lower())


def read(path):
    with open(path, encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            yield {norm(k): (v or "").strip() for k, v in row.items() if k and (v or "").strip() and norm(k) in KEEP}


def main():
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    slug, src, out = sys.argv[1:]
    want = {"fivestar": "fivestar", "capital": "capital"}[slug]
    os.makedirs(out, exist_ok=True)
    counts = {}

    def mine(r):
        acct = norm(r.get("accountname", ""))
        return not acct or want in acct

    def write(kind, rows):
        with open(os.path.join(out, f"{kind}.jsonl"), "w", encoding="utf-8") as f:
            for r in rows:
                f.write(json.dumps(r, ensure_ascii=False) + "\n")
        counts[kind] = len(rows)

    for kind, name in FILES.items():
        p = os.path.join(src, name)
        if os.path.exists(p):
            rows = [r for r in read(p) if mine(r)]
            write(kind, rows)
            if kind == "invoices":
                pays = []
                for r in rows:
                    no = r.get("invoice") or r.get("invoicenumber") or r.get("invoiceno")
                    status = (r.get("status") or "").lower()
                    amt = r.get("paid") or r.get("amountpaid") or (r.get("total") if "paid" in status and "unpaid" not in status else None)
                    if no and amt and re.sub(r"[^0-9.]", "", amt) not in ("", "0", "000", "0.00"):
                        pays.append({"paymentid": f"invoice-{no}", "invoice": no, "clientname": r.get("clientname"),
                                     "amount": amt, "date": r.get("paiddate") or r.get("markedpaiddate") or r.get("issueddate")})
                write("payments", pays)
    req = os.path.join(src, f"REQ_{slug.upper()}.csv")
    if os.path.exists(req):
        write("requests", list(read(req)))
    print(json.dumps(counts))


if __name__ == "__main__":
    main()

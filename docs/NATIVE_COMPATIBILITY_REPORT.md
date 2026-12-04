# Native Compatibility Report

## Scope and Outcome

This report distinguishes passive discovery evidence from live TCP compatibility evidence. The target was
Open Sound Meter on `PROPRESENTER` at `192.168.2.68:49007`, advertised as `v1.5.2`.

Passive UDP discovery succeeded. Native TCP compatibility was **not established**: the authorized read-only
capture process reached approximately 14.5 GB resident memory during response processing and was terminated.
No retry was made, and no raw response was persisted for independent inspection.

## Evidence

| Area | Result |
|---|---|
| UDP hello identity | Observed server UUID `{70f4029b-1083-4911-ac80-a9ff73afec95}`, hostname `PROPRESENTER`, sender `192.168.2.68`, advertised version `v1.5.2`, TCP port `49007` |
| Advertised source | `Measurement`, UUID `{f8c854f5-1a16-42dd-8ab1-8f33b5c2b84c}` |
| Advertised generator state | `disable` |
| TCP protocol framing | Not verified against a persisted native response |
| Qt prefix and zlib compatibility | Not verified against a persisted native response |
| Native settings schema | Not observed |
| Native measurement schema and values | Not observed |
| Peer termination/trailing-data behavior | Not verified from persisted evidence |

The repository's offline protocol implementation and mock tests are not substitutes for this missing live
compatibility evidence. The observed memory surge is recorded as an operational failure; its cause has not
been determined.

## Compatibility Conclusion

The only confirmed native compatibility fact from this run is the server identity and advertised source
inventory in UDP hello messages. TCP settings/data compatibility, measurement semantics, and fixture
replayability remain **unknown**. Do not use this run as validation for acoustic measurements or calibration.

No further live requests were made after the resource anomaly. Phase 3B is not authorized by this report.

export interface EncodedNode {
  id: string;
  sandboxed: boolean;
  tier: "adfree" | "fast" | "backup" | "dl";
  m: string;
  t: string;
}

export interface EncodedDownloadNode {
  id: string;
  m: string;
  t: string;
}

export const ENCODED_TRAILER_TEMPLATE = "aHR0cHM6Ly93d3cueW91dHViZS1ub2Nvb2tpZS5jb20vZW1iZWQve3lvdXR1YmVLZXl9P2F1dG9wbGF5PTEmY29udHJvbHM9MSZtb2Rlc3RicmFuZGluZz0xJnJlbD0wJml2X2xvYWRfcG9saWN5PTMmZW5hYmxlanNhcGk9MQ==";

export const ENCODED_NODES: EncodedNode[] = [
  {
    "id": "n1",
    "sandboxed": true,
    "tier": "adfree",
    "m": "aHR0cHM6Ly9wbGF5ZXIuY2luZXpvLmxpdmUvZW1iZWQvbW92aWUve3RtZGJJZH0=",
    "t": "aHR0cHM6Ly9wbGF5ZXIuY2luZXpvLmxpdmUvZW1iZWQvdHYve3RtZGJJZH0ve3NlYXNvbn0ve2VwaXNvZGV9"
  },
  {
    "id": "n2",
    "sandboxed": false,
    "tier": "fast",
    "m": "aHR0cHM6Ly92aWRib2x0LnByby9tb3ZpZS97dG1kYklkfQ==",
    "t": "aHR0cHM6Ly92aWRib2x0LnByby90di97dG1kYklkfS97c2Vhc29ufS97ZXBpc29kZX0="
  },
  {
    "id": "n3",
    "sandboxed": false,
    "tier": "fast",
    "m": "aHR0cHM6Ly92aWRsaW5rLnByby9tb3ZpZS97dG1kYklkfQ==",
    "t": "aHR0cHM6Ly92aWRsaW5rLnByby90di97dG1kYklkfS97c2Vhc29ufS97ZXBpc29kZX0="
  },
  {
    "id": "n4",
    "sandboxed": false,
    "tier": "fast",
    "m": "aHR0cHM6Ly92aWRmYXN0LnZjL21vdmllL3t0bWRiSWR9",
    "t": "aHR0cHM6Ly92aWRmYXN0LnZjL3R2L3t0bWRiSWR9L3tzZWFzb259L3tlcGlzb2RlfQ=="
  },
  {
    "id": "n5",
    "sandboxed": false,
    "tier": "fast",
    "m": "aHR0cHM6Ly92aWRjb3JlLm9yZy9lbWJlZC9tb3ZpZS97dG1kYklkfQ==",
    "t": "aHR0cHM6Ly92aWRjb3JlLm9yZy9lbWJlZC90di97dG1kYklkfS97c2Vhc29ufS97ZXBpc29kZX0="
  },
  {
    "id": "n6",
    "sandboxed": false,
    "tier": "fast",
    "m": "aHR0cHM6Ly92aWRzcmMubWUvZW1iZWQvbW92aWUve3RtZGJJZH0=",
    "t": "aHR0cHM6Ly92aWRzcmMubWUvZW1iZWQvdHYve3RtZGJJZH0ve3NlYXNvbn0ve2VwaXNvZGV9"
  },
  {
    "id": "n7",
    "sandboxed": false,
    "tier": "fast",
    "m": "aHR0cHM6Ly9lbWJlZC5zbWFzaHlzdHJlYW0uY29tL3BsYXllcmUucGhwP3RtZGI9e3RtZGJJZH0=",
    "t": "aHR0cHM6Ly9lbWJlZC5zbWFzaHlzdHJlYW0uY29tL3BsYXllcmUucGhwP3RtZGI9e3RtZGJJZH0mc2Vhc29uPXtzZWFzb259JmVwaXNvZGU9e2VwaXNvZGV9"
  },
  {
    "id": "n8",
    "sandboxed": false,
    "tier": "fast",
    "m": "aHR0cHM6Ly93d3cubm9udG9uZ28ud2luL2VtYmVkL21vdmllL3t0bWRiSWR9",
    "t": "aHR0cHM6Ly93d3cubm9udG9uZ28ud2luL2VtYmVkL3R2L3t0bWRiSWR9L3tzZWFzb259L3tlcGlzb2RlfQ=="
  },
  {
    "id": "n9",
    "sandboxed": false,
    "tier": "backup",
    "m": "aHR0cHM6Ly9wbGF5ZXIudmlkZWFzeS5uZXQvbW92aWUve3RtZGJJZH0=",
    "t": "aHR0cHM6Ly9wbGF5ZXIudmlkZWFzeS5uZXQvdHYve3RtZGJJZH0ve3NlYXNvbn0ve2VwaXNvZGV9"
  },
  {
    "id": "n10",
    "sandboxed": false,
    "tier": "backup",
    "m": "aHR0cHM6Ly9wbGF5ZXIuYXV0b2VtYmVkLmNjL2VtYmVkL21vdmllL3t0bWRiSWR9",
    "t": "aHR0cHM6Ly9wbGF5ZXIuYXV0b2VtYmVkLmNjL2VtYmVkL3R2L3t0bWRiSWR9L3tzZWFzb259L3tlcGlzb2RlfQ=="
  },
  {
    "id": "n11",
    "sandboxed": false,
    "tier": "backup",
    "m": "aHR0cHM6Ly92aWRzcmMuY2MvdjIvZW1iZWQvbW92aWUve3RtZGJJZH0=",
    "t": "aHR0cHM6Ly92aWRzcmMuY2MvdjIvZW1iZWQvdHYve3RtZGJJZH0ve3NlYXNvbn0ve2VwaXNvZGV9"
  },
  {
    "id": "n12",
    "sandboxed": false,
    "tier": "backup",
    "m": "aHR0cHM6Ly92aWRzcmMudG8vZW1iZWQvbW92aWUve3RtZGJJZH0=",
    "t": "aHR0cHM6Ly92aWRzcmMudG8vZW1iZWQvdHYve3RtZGJJZH0ve3NlYXNvbn0ve2VwaXNvZGV9"
  },
  {
    "id": "n13",
    "sandboxed": false,
    "tier": "backup",
    "m": "aHR0cHM6Ly9lbWJlZC5zdS9lbWJlZC9tb3ZpZS97dG1kYklkfQ==",
    "t": "aHR0cHM6Ly9lbWJlZC5zdS9lbWJlZC90di97dG1kYklkfS97c2Vhc29ufS97ZXBpc29kZX0="
  },
  {
    "id": "n14",
    "sandboxed": false,
    "tier": "backup",
    "m": "aHR0cHM6Ly92aWRzcmMucHJvL2VtYmVkL21vdmllL3t0bWRiSWR9",
    "t": "aHR0cHM6Ly92aWRzcmMucHJvL2VtYmVkL3R2L3t0bWRiSWR9L3tzZWFzb259L3tlcGlzb2RlfQ=="
  },
  {
    "id": "n15",
    "sandboxed": false,
    "tier": "backup",
    "m": "aHR0cHM6Ly92aWRzcmMuaWN1L2VtYmVkL21vdmllL3t0bWRiSWR9",
    "t": "aHR0cHM6Ly92aWRzcmMuaWN1L2VtYmVkL3R2L3t0bWRiSWR9L3tzZWFzb259L3tlcGlzb2RlfQ=="
  },
  {
    "id": "n16",
    "sandboxed": false,
    "tier": "backup",
    "m": "aHR0cHM6Ly92aXhzcmMudG8vbW92aWUve3RtZGJJZH0=",
    "t": "aHR0cHM6Ly92aXhzcmMudG8vdHYve3RtZGJJZH0ve3NlYXNvbn0ve2VwaXNvZGV9"
  },
  {
    "id": "n17",
    "sandboxed": false,
    "tier": "backup",
    "m": "aHR0cHM6Ly92aWRiaW5nZS5kZXYvZW1iZWQvbW92aWUve3RtZGJJZH0=",
    "t": "aHR0cHM6Ly92aWRiaW5nZS5kZXYvZW1iZWQvdHYve3RtZGJJZH0ve3NlYXNvbn0ve2VwaXNvZGV9"
  },
  {
    "id": "n18",
    "sandboxed": false,
    "tier": "backup",
    "m": "aHR0cHM6Ly9tdWx0aWVtYmVkLm1vdi8/dmlkZW9faWQ9e3RtZGJJZH0mdG1kYj0x",
    "t": "aHR0cHM6Ly9tdWx0aWVtYmVkLm1vdi8/dmlkZW9faWQ9e3RtZGJJZH0mdG1kYj0xJnM9e3NlYXNvbn0mZT17ZXBpc29kZX0="
  },
  {
    "id": "n19",
    "sandboxed": false,
    "tier": "backup",
    "m": "aHR0cHM6Ly9zdXBlcmVtYmVkLnN0cmVhbS9tb3ZpZT90bWRiPTEmaWQ9e3RtZGJJZH0=",
    "t": "aHR0cHM6Ly9zdXBlcmVtYmVkLnN0cmVhbS90dj90bWRiPTEmaWQ9e3RtZGJJZH0mc2Vhc29uPXtzZWFzb259JmVwaXNvZGU9e2VwaXNvZGV9"
  },
  {
    "id": "n20",
    "sandboxed": false,
    "tier": "backup",
    "m": "aHR0cHM6Ly92aWRzcmMubmV0L2VtYmVkL21vdmllL3t0bWRiSWR9",
    "t": "aHR0cHM6Ly92aWRzcmMubmV0L2VtYmVkL3R2L3t0bWRiSWR9L3tzZWFzb259L3tlcGlzb2RlfQ=="
  },
  {
    "id": "n21",
    "sandboxed": false,
    "tier": "backup",
    "m": "aHR0cHM6Ly92aWRzcmMucmlwL2VtYmVkL21vdmllL3t0bWRiSWR9",
    "t": "aHR0cHM6Ly92aWRzcmMucmlwL2VtYmVkL3R2L3t0bWRiSWR9L3tzZWFzb259L3tlcGlzb2RlfQ=="
  },
  {
    "id": "n22",
    "sandboxed": false,
    "tier": "backup",
    "m": "aHR0cHM6Ly9hdXRvZW1iZWQuY28vbW92aWUvdG1kYi97dG1kYklkfQ==",
    "t": "aHR0cHM6Ly9hdXRvZW1iZWQuY28vdHYvdG1kYi97dG1kYklkfS17c2Vhc29ufS17ZXBpc29kZX0="
  },
  {
    "id": "n23",
    "sandboxed": false,
    "tier": "backup",
    "m": "aHR0cHM6Ly9tb3ZpZXNhcGkuY2x1Yi9tb3ZpZS97dG1kYklkfQ==",
    "t": "aHR0cHM6Ly9tb3ZpZXNhcGkuY2x1Yi90di97dG1kYklkfS17c2Vhc29ufS17ZXBpc29kZX0="
  },
  {
    "id": "n24",
    "sandboxed": false,
    "tier": "backup",
    "m": "aHR0cHM6Ly93d3cuMmVtYmVkLmNjL2VtYmVkL3t0bWRiSWR9",
    "t": "aHR0cHM6Ly93d3cuMmVtYmVkLmNjL2VtYmVkdHYve3RtZGJJZH0mcz17c2Vhc29ufSZlPXtlcGlzb2RlfQ=="
  },
  {
    "id": "n25",
    "sandboxed": false,
    "tier": "backup",
    "m": "aHR0cHM6Ly9tb3ZpZWUudHYvZW1iZWQvbW92aWUve3RtZGJJZH0=",
    "t": "aHR0cHM6Ly9tb3ZpZWUudHYvZW1iZWQvdHYve3RtZGJJZH0/cz17c2Vhc29ufSZlPXtlcGlzb2RlfQ=="
  },
  {
    "id": "n26",
    "sandboxed": false,
    "tier": "backup",
    "m": "aHR0cHM6Ly9wbGF5ZXIudmlkaWZ5LnRvcC9lbWJlZC9tb3ZpZS97dG1kYklkfT9hdXRvcGxheT10cnVl",
    "t": "aHR0cHM6Ly9wbGF5ZXIudmlkaWZ5LnRvcC9lbWJlZC90di97dG1kYklkfS97c2Vhc29ufS97ZXBpc29kZX0/YXV0b3BsYXk9dHJ1ZQ=="
  },
  {
    "id": "n27",
    "sandboxed": false,
    "tier": "dl",
    "m": "aHR0cHM6Ly9wbGF5ZXIudmlkbG92ZS5jYy9lbWJlZC9tb3ZpZS97dG1kYklkfT9hdXRvcGxheT10cnVlJm5leHRidXR0b249dHJ1ZSZkb3dubG9hZD10cnVl",
    "t": "aHR0cHM6Ly9wbGF5ZXIudmlkbG92ZS5jYy9lbWJlZC90di97dG1kYklkfS97c2Vhc29ufS97ZXBpc29kZX0/YXV0b3BsYXk9dHJ1ZSZuZXh0YnV0dG9uPXRydWUmZG93bmxvYWQ9dHJ1ZQ=="
  },
  {
    "id": "n28",
    "sandboxed": false,
    "tier": "backup",
    "m": "aHR0cHM6Ly9lbWJlZC53YXJlemNkbi5saW5rL21vdmllL3t0bWRiSWR9",
    "t": "aHR0cHM6Ly9lbWJlZC53YXJlemNkbi5saW5rL3R2L3t0bWRiSWR9L3tzZWFzb259L3tlcGlzb2RlfQ=="
  },
  {
    "id": "n29",
    "sandboxed": false,
    "tier": "backup",
    "m": "aHR0cHM6Ly92aWRzcmMuaW4vZW1iZWQvbW92aWUve3RtZGJJZH0=",
    "t": "aHR0cHM6Ly92aWRzcmMuaW4vZW1iZWQvdHYve3RtZGJJZH0ve3NlYXNvbn0ve2VwaXNvZGV9"
  },
  {
    "id": "n30",
    "sandboxed": false,
    "tier": "backup",
    "m": "aHR0cHM6Ly92aWRzcmMucG0vZW1iZWQvbW92aWUve3RtZGJJZH0=",
    "t": "aHR0cHM6Ly92aWRzcmMucG0vZW1iZWQvdHYve3RtZGJJZH0ve3NlYXNvbn0ve2VwaXNvZGV9"
  }
];

export const ENCODED_DOWNLOAD_NODES: EncodedDownloadNode[] = [
  {
    "id": "dl1",
    "m": "aHR0cHM6Ly9wbGF5ZXIudmlkbG92ZS5jYy9lbWJlZC9tb3ZpZS97dG1kYklkfT9kb3dubG9hZD10cnVl",
    "t": "aHR0cHM6Ly9wbGF5ZXIudmlkbG92ZS5jYy9lbWJlZC90di97dG1kYklkfS97c2Vhc29ufS97ZXBpc29kZX0/ZG93bmxvYWQ9dHJ1ZQ=="
  },
  {
    "id": "dl2",
    "m": "aHR0cHM6Ly9kbC52aWRzcmMudmlwL21vdmllL3t0bWRiSWR9",
    "t": "aHR0cHM6Ly9kbC52aWRzcmMudmlwL3R2L3t0bWRiSWR9L3tzZWFzb259L3tlcGlzb2RlfQ=="
  },
  {
    "id": "dl3",
    "m": "aHR0cHM6Ly9wbGF5ZXIuY2luZXpvLmxpdmUvZW1iZWQvbW92aWUve3RtZGJJZH0=",
    "t": "aHR0cHM6Ly9wbGF5ZXIuY2luZXpvLmxpdmUvZW1iZWQvdHYve3RtZGJJZH0ve3NlYXNvbn0ve2VwaXNvZGV9"
  }
];

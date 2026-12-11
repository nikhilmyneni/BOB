const Voting = artifacts.require("Voting");

contract("Voting", (accounts) => {
  const owner = accounts[0];
  const voter1 = accounts[1];
  const voter2 = accounts[2];
  const nonOwner = accounts[3];

  let voting;

  beforeEach(async () => {
    voting = await Voting.new({ from: owner });
  });

  describe("Deployment", () => {
    it("should set the deployer as owner", async () => {
      const contractOwner = await voting.owner();
      assert.equal(contractOwner, owner, "Owner should be the deployer");
    });

    it("should start with zero candidates", async () => {
      const count = await voting.getCountCandidates();
      assert.equal(count.toNumber(), 0, "Should have no candidates initially");
    });

    it("should start with unset dates", async () => {
      const dates = await voting.getDates();
      assert.equal(dates[0].toNumber(), 0, "Start date should be 0");
      assert.equal(dates[1].toNumber(), 0, "End date should be 0");
    });
  });

  describe("Add Candidate", () => {
    it("should allow owner to add a candidate", async () => {
      const tx = await voting.addCandidate("Alice", "Party A", { from: owner });
      const count = await voting.getCountCandidates();
      assert.equal(count.toNumber(), 1, "Should have 1 candidate");

      const candidate = await voting.getCandidate(1);
      assert.equal(candidate[1], "Alice", "Name should be Alice");
      assert.equal(candidate[2], "Party A", "Party should be Party A");
      assert.equal(candidate[3].toNumber(), 0, "Vote count should be 0");

      // Check event
      assert.equal(tx.logs[0].event, "CandidateAdded");
      assert.equal(tx.logs[0].args.name, "Alice");
    });

    it("should reject non-owner adding candidate", async () => {
      try {
        await voting.addCandidate("Bob", "Party B", { from: nonOwner });
        assert.fail("Should have thrown");
      } catch (err) {
        assert(err.message.includes("Only owner"), "Should revert with access control error");
      }
    });

    it("should reject empty name", async () => {
      try {
        await voting.addCandidate("", "Party A", { from: owner });
        assert.fail("Should have thrown");
      } catch (err) {
        assert(err.message.includes("Name cannot be empty"), "Should revert for empty name");
      }
    });

    it("should reject empty party", async () => {
      try {
        await voting.addCandidate("Alice", "", { from: owner });
        assert.fail("Should have thrown");
      } catch (err) {
        assert(err.message.includes("Party cannot be empty"), "Should revert for empty party");
      }
    });

    it("should add multiple candidates with correct IDs", async () => {
      await voting.addCandidate("Alice", "Party A", { from: owner });
      await voting.addCandidate("Bob", "Party B", { from: owner });
      await voting.addCandidate("Charlie", "Party C", { from: owner });

      const count = await voting.getCountCandidates();
      assert.equal(count.toNumber(), 3);

      const c2 = await voting.getCandidate(2);
      assert.equal(c2[1], "Bob");
    });
  });

  describe("Set Dates", () => {
    it("should allow owner to set dates", async () => {
      const now = Math.floor(Date.now() / 1000);
      const start = now + 100;
      const end = now + 10000;

      const tx = await voting.setDates(start, end, { from: owner });

      const dates = await voting.getDates();
      assert.equal(dates[0].toNumber(), start);
      assert.equal(dates[1].toNumber(), end);

      assert.equal(tx.logs[0].event, "DatesSet");
    });

    it("should reject non-owner setting dates", async () => {
      const now = Math.floor(Date.now() / 1000);
      try {
        await voting.setDates(now + 100, now + 10000, { from: nonOwner });
        assert.fail("Should have thrown");
      } catch (err) {
        assert(err.message.includes("Only owner"), "Should revert with access control error");
      }
    });

    it("should reject setting dates twice", async () => {
      const now = Math.floor(Date.now() / 1000);
      await voting.setDates(now + 100, now + 10000, { from: owner });
      try {
        await voting.setDates(now + 200, now + 20000, { from: owner });
        assert.fail("Should have thrown");
      } catch (err) {
        assert(err.message.includes("Dates already set"));
      }
    });

    it("should reject end before start", async () => {
      const now = Math.floor(Date.now() / 1000);
      try {
        await voting.setDates(now + 10000, now + 100, { from: owner });
        assert.fail("Should have thrown");
      } catch (err) {
        assert(err.message.includes("End must be after start"));
      }
    });
  });

  describe("Voting", () => {
    let start, end;

    beforeEach(async () => {
      await voting.addCandidate("Alice", "Party A", { from: owner });
      await voting.addCandidate("Bob", "Party B", { from: owner });

      // Set dates: start = 1 second ago (approximately), end = far future
      // We use a small start time to allow voting immediately
      const now = Math.floor(Date.now() / 1000);
      start = now + 2;
      end = now + 100000;
      await voting.setDates(start, end, { from: owner });
    });

    it("should allow a voter to vote during active period", async () => {
      // Wait for voting to start
      await new Promise(resolve => setTimeout(resolve, 3000));

      const tx = await voting.vote(1, { from: voter1 });

      const candidate = await voting.getCandidate(1);
      assert.equal(candidate[3].toNumber(), 1, "Vote count should be 1");

      const hasVoted = await voting.checkVote({ from: voter1 });
      assert.equal(hasVoted, true, "Voter should be marked as voted");

      assert.equal(tx.logs[0].event, "VoteCast");
      assert.equal(tx.logs[0].args.voter, voter1);
    });

    it("should prevent double voting", async () => {
      await new Promise(resolve => setTimeout(resolve, 3000));

      await voting.vote(1, { from: voter1 });
      try {
        await voting.vote(2, { from: voter1 });
        assert.fail("Should have thrown");
      } catch (err) {
        assert(err.message.includes("Already voted"));
      }
    });

    it("should reject invalid candidate ID", async () => {
      await new Promise(resolve => setTimeout(resolve, 3000));

      try {
        await voting.vote(99, { from: voter1 });
        assert.fail("Should have thrown");
      } catch (err) {
        assert(err.message.includes("Invalid candidate ID"));
      }
    });

    it("should reject vote with candidate ID 0", async () => {
      await new Promise(resolve => setTimeout(resolve, 3000));

      try {
        await voting.vote(0, { from: voter1 });
        assert.fail("Should have thrown");
      } catch (err) {
        assert(err.message.includes("Invalid candidate ID"));
      }
    });

    it("should allow multiple voters to vote for different candidates", async () => {
      await new Promise(resolve => setTimeout(resolve, 3000));

      await voting.vote(1, { from: voter1 });
      await voting.vote(2, { from: voter2 });

      const c1 = await voting.getCandidate(1);
      const c2 = await voting.getCandidate(2);
      assert.equal(c1[3].toNumber(), 1);
      assert.equal(c2[3].toNumber(), 1);
    });
  });

  describe("getCandidate validation", () => {
    it("should reject invalid candidate ID", async () => {
      try {
        await voting.getCandidate(1);
        assert.fail("Should have thrown");
      } catch (err) {
        assert(err.message.includes("Invalid candidate ID"));
      }
    });
  });
});
